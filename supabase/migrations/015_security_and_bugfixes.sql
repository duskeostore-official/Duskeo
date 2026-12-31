-- Security, integrity, and bugfix hardening migration for Duskeo.
-- Safe and idempotent: guards optional tables/functions in case earlier migrations
-- (such as 007_pincode_locations.sql or 014_nimbuspost_package_presets.sql) were not applied.

-- 1. Remove legacy public inventory drain RPC immediately.
drop function if exists public.take_inventory(text, text, integer);

-- 2. Enforce safe URL schemes on storefront links and shipment tracking URLs.
do $$
begin
  if to_regclass('public.storefront_content') is not null
    and not exists (
      select 1 from pg_constraint where conname = 'storefront_content_link_url_safe'
    ) then
    alter table public.storefront_content
      add constraint storefront_content_link_url_safe
      check (
        link_url is null
        or link_url = ''
        or link_url ~ '^(#|/|https?://)'
      ) not valid;
  end if;

  if to_regclass('public.shipments') is not null
    and not exists (
      select 1 from pg_constraint where conname = 'shipments_tracking_url_safe'
    ) then
    alter table public.shipments
      add constraint shipments_tracking_url_safe
      check (
        tracking_url is null
        or tracking_url = ''
        or tracking_url ~ '^https?://'
      ) not valid;
  end if;
end $$;

-- 3. Restrict direct client updates on public.shipments to tracking/label metadata only.
do $$
begin
  if to_regclass('public.shipments') is not null then
    revoke update on public.shipments from authenticated;
    grant update (courier, awb_number, tracking_url, label_key) on public.shipments to authenticated;
  end if;
end $$;

-- 4. Lock down global pincode_locations cache writes to admins / service role (when table exists).
do $$
begin
  if to_regclass('public.pincode_locations') is not null then
    drop policy if exists "customers cache pincode locations" on public.pincode_locations;
    drop policy if exists "customers update cached pincode locations" on public.pincode_locations;
    drop policy if exists "pincode_locations_insert_authenticated" on public.pincode_locations;
    drop policy if exists "pincode_locations_update_authenticated" on public.pincode_locations;
    drop policy if exists "Authenticated users can insert pincode locations" on public.pincode_locations;
    drop policy if exists "Authenticated users can update pincode locations" on public.pincode_locations;
    drop policy if exists "Admins manage pincode locations" on public.pincode_locations;

    create policy "Admins manage pincode locations"
      on public.pincode_locations
      for all
      to authenticated
      using (public.is_admin())
      with check (public.is_admin());
  else
    raise notice 'Skipping public.pincode_locations policy update: table does not exist (apply 007_pincode_locations.sql first if needed).';
  end if;
end $$;

-- 5. Add admin DELETE policy on custom_design_requests for moderation/cleanup.
do $$
begin
  if to_regclass('public.custom_design_requests') is not null then
    drop policy if exists "Admins delete custom design requests" on public.custom_design_requests;
    create policy "Admins delete custom design requests"
      on public.custom_design_requests
      for delete
      to authenticated
      using (public.is_admin());
  end if;
end $$;

-- 6. Guard apply_payment_webhook (exact 003 signature) against order/provider mismatches,
--    terminal-status downgrades, and silent duplicate captures.
do $$
begin
  if to_regclass('public.orders') is not null
    and to_regclass('public.payments') is not null
    and to_regtype('public.payment_method_t') is not null
    and to_regtype('public.payment_status_t') is not null then

    execute $fn$
      create or replace function public.apply_payment_webhook(
        p_order_id bigint,
        p_provider text,
        p_provider_order_id text,
        p_provider_payment_id text,
        p_method public.payment_method_t,
        p_amount_paise integer,
        p_status public.payment_status_t,
        p_raw jsonb default null,
        p_error_code text default null,
        p_error_reason text default null
      )
      returns text
      language plpgsql
      security definer
      set search_path = public
      as $body$
      declare
        o record;
        v_existing public.payments%rowtype;
        v_pay_id bigint;
        v_is_same_capture boolean := false;
      begin
        if not private.is_service() then
          raise exception 'Only the payment server can call this';
        end if;

        select * into o from public.orders where id = p_order_id for update;
        if not found then
          raise exception 'Order % not found', p_order_id;
        end if;

        select * into v_existing
          from public.payments
         where provider_payment_id = p_provider_payment_id
         for update;

        if found then
          if v_existing.order_id <> p_order_id or v_existing.provider <> p_provider then
            raise exception 'Payment identifier conflict for order %', p_order_id;
          end if;

          if v_existing.status in ('captured', 'partially_refunded', 'refunded') and p_status = 'failed' then
            return 'ignored_terminal_payment';
          end if;

          if v_existing.status = 'captured' and p_status = 'captured' then
            v_is_same_capture := true;
          end if;

          update public.payments
             set status = case
                   when status in ('captured', 'partially_refunded', 'refunded') then status
                   else p_status
                 end,
                 raw = coalesce(p_raw, raw),
                 error_code = case
                   when status in ('captured', 'partially_refunded', 'refunded') then error_code
                   else p_error_code
                 end,
                 error_reason = case
                   when status in ('captured', 'partially_refunded', 'refunded') then error_reason
                   else p_error_reason
                 end,
                 updated_at = now()
           where id = v_existing.id
           returning id into v_pay_id;
        else
          insert into public.payments (
            order_id, provider, provider_order_id, provider_payment_id,
            method, amount_paise, status, raw, error_code, error_reason
          )
          values (
            p_order_id, p_provider, p_provider_order_id, p_provider_payment_id,
            p_method, p_amount_paise, p_status, p_raw, p_error_code, p_error_reason
          )
          returning id into v_pay_id;
        end if;

        if p_status <> 'captured' then
          return 'recorded';
        end if;

        if exists (select 1 from public.refunds where payment_id = v_pay_id) then
          return 'already_handled';
        end if;

        if o.status = 'pending_payment' then
          if p_amount_paise <> o.total_paise then
            perform private.issue_refund(o.id, null, null, p_amount_paise, 'original_payment');
            return 'amount_mismatch_refunded';
          end if;
          update public.orders
             set status = 'placed',
                 placed_at = now(),
                 expires_at = null,
                 payment_method = p_method
           where id = o.id;
          update public.order_items
             set status = 'placed'
           where order_id = o.id
             and status = 'pending_payment';
          perform private.notify(
            o.user_id,
            'order_placed',
            'Order placed',
            'Order ' || o.order_number || ' is confirmed.',
            jsonb_build_object('order_id', o.id)
          );
          return 'placed';
        elsif o.status = 'cancelled' then
          perform private.issue_refund(o.id, null, null, p_amount_paise, 'original_payment');
          return 'late_payment_refunded';
        elsif o.status in ('placed', 'completed') and not v_is_same_capture then
          perform private.issue_refund(o.id, null, null, p_amount_paise, 'original_payment');
          return 'duplicate_payment_refunded';
        end if;

        return 'already_placed';
      end
      $body$;
    $fn$;

    revoke execute on function public.apply_payment_webhook(bigint, text, text, text, public.payment_method_t, integer, public.payment_status_t, jsonb, text, text) from public, anon, authenticated;
    grant execute on function public.apply_payment_webhook(bigint, text, text, text, public.payment_method_t, integer, public.payment_status_t, jsonb, text, text) to service_role;
  end if;
end $$;

-- 7. Prevent overlapping NimbusPost shipment reservations (exact 014 signature).
do $$
begin
  if to_regclass('public.nimbuspost_shipment_bookings') is not null then
    execute $fn$
      create or replace function public.reserve_nimbuspost_shipment(p_order_id bigint, p_item_ids bigint[])
      returns table (booking_id uuid, nimbuspost_order_number text)
      language plpgsql
      security definer
      set search_path = public
      as $body$
      declare
        v_order public.orders%rowtype;
        v_item_ids bigint[];
        v_warehouse_id integer;
        v_booking public.nimbuspost_shipment_bookings%rowtype;
      begin
        if not private.is_service() then raise exception 'Not allowed'; end if;
        if p_item_ids is null or cardinality(p_item_ids) = 0
          or cardinality(p_item_ids) > 50
          or cardinality(p_item_ids) <> (select count(distinct item_id) from unnest(p_item_ids) as ids(item_id)) then
          raise exception 'Invalid shipment item selection';
        end if;

        select * into v_order from public.orders where id = p_order_id for update;
        if not found or v_order.status <> 'placed' then raise exception 'Order is not ready to ship'; end if;

        select array_agg(oi.id order by oi.id), min(oi.warehouse_id)
          into v_item_ids, v_warehouse_id
          from public.order_items oi
         where oi.order_id = p_order_id
           and oi.id = any (p_item_ids)
           and oi.status = 'placed'
           and oi.shipment_id is null
         having count(*) = cardinality(p_item_ids)
            and count(distinct oi.warehouse_id) = 1;
        if v_item_ids is null then
          raise exception 'Items must be unshipped and from this order and warehouse';
        end if;

        if exists (
          select 1
            from public.nimbuspost_shipment_bookings
           where order_id = p_order_id
             and status in ('pending', 'booked')
             and item_ids && v_item_ids
        ) then
          raise exception 'One or more selected items already have a pending or booked NimbusPost shipment';
        end if;

        select * into v_booking
          from public.nimbuspost_shipment_bookings
         where order_id = p_order_id and item_ids = v_item_ids
         for update;
        if found then
          update public.nimbuspost_shipment_bookings
             set status = 'pending', nimbuspost_order_id = null, shipment_id = null,
                 error_message = null, updated_at = now()
           where id = v_booking.id
           returning * into v_booking;
        else
          insert into public.nimbuspost_shipment_bookings
            (order_id, item_ids, nimbuspost_order_number)
          values
            (p_order_id, v_item_ids, 'DSK-' || p_order_id || '-' || v_warehouse_id || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
          returning * into v_booking;
        end if;

        return query select v_booking.id, v_booking.nimbuspost_order_number;
      end
      $body$;
    $fn$;

    revoke execute on function public.reserve_nimbuspost_shipment(bigint, bigint[]) from public, anon, authenticated;
    grant execute on function public.reserve_nimbuspost_shipment(bigint, bigint[]) to service_role;
  end if;
end $$;

-- 8. Also assign shipping packages when an order is INSERTed directly as 'placed' (e.g. exchanges).
do $$
begin
  if to_regclass('public.orders') is not null
    and to_regprocedure('private.assign_order_shipping_packages()') is not null then
    drop trigger if exists orders_assign_shipping_packages on public.orders;
    create trigger orders_assign_shipping_packages
      after insert or update of status on public.orders
      for each row
      when (new.status = 'placed')
      execute function private.assign_order_shipping_packages();
  end if;
end $$;

-- 9. Guard mark_refund against missing rows or reverting processed refunds.
do $$
begin
  if to_regclass('public.refunds') is not null
    and to_regtype('public.refund_status_t') is not null then
    execute $fn$
      create or replace function public.mark_refund(
        p_refund_id bigint,
        p_status public.refund_status_t,
        p_provider_refund_id text default null
      )
      returns void
      language plpgsql
      security definer
      set search_path = public
      as $body$
      declare
        v_refund public.refunds%rowtype;
      begin
        if not (private.is_service() or private.is_staff('support')) then
          raise exception 'Not allowed';
        end if;

        select * into v_refund from public.refunds where id = p_refund_id for update;
        if not found then
          raise exception 'Refund % not found', p_refund_id;
        end if;

        if v_refund.status = 'processed' and p_status <> 'processed' then
          raise exception 'A processed refund cannot be reverted to %', p_status;
        end if;

        update public.refunds
           set status = p_status,
               provider_refund_id = coalesce(p_provider_refund_id, provider_refund_id),
               processed_at = case when p_status = 'processed' then coalesce(processed_at, now()) else processed_at end
         where id = p_refund_id;

        if p_status = 'processed' and v_refund.payment_id is not null then
          update public.payments p
             set status = case
                   when (select sum(amount_paise) from public.refunds r where r.payment_id = p.id and r.status = 'processed') >= p.amount_paise
                     then 'refunded'::public.payment_status_t
                   else 'partially_refunded'::public.payment_status_t
                 end
           where p.id = v_refund.payment_id;
        end if;
      end
      $body$;
    $fn$;
  end if;
end $$;
