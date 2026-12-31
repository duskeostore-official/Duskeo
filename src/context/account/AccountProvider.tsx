import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { isValidPhone } from '../../utils/phone'
import { AccountContext, type Address, type NewAddress, type OrderSummary } from './accountContext'

const ADDRESS_COLUMNS = 'id, name, phone, line1, line2, landmark, city, state, pincode, address_type, is_default'
const ORDER_COLUMNS = 'id, order_number, status, total_paise, item_count, created_at'
const PENDING_CHECK_WINDOW_MS = 24 * 60 * 60 * 1000
const MAX_AUTO_VERIFY_ORDERS = 3

/** Signed-in customer's profile, saved addresses and orders (all limited to their own rows by RLS). */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [authEmail, setAuthEmail] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [gender, setGender] = useState<'' | 'male' | 'female' | 'other'>('')
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [addresses, setAddresses] = useState<Address[]>([])
  const [orders, setOrders] = useState<OrderSummary[]>([])
  const [loading, setLoading] = useState(false)
  const currentUserId = useRef<string | null>(null)
  const authEmailRef = useRef('')
  const addressesRef = useRef<Address[]>([])

  useEffect(() => {
    authEmailRef.current = authEmail
  }, [authEmail])

  useEffect(() => {
    addressesRef.current = addresses
  }, [addresses])

  useEffect(() => {
    // Synchronously clear all PII on sign-out or direct account switch.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUserId = session?.user.id ?? null
      const changed = currentUserId.current !== nextUserId
      currentUserId.current = nextUserId
      if (changed) {
        setName('')
        setEmail('')
        setPhone('')
        setGender('')
        setDateOfBirth('')
        setAddresses([])
        setOrders([])
        setLoading(Boolean(nextUserId))
      }
      setUserId(nextUserId)
      setAuthEmail(session?.user.email ?? '')
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const loadAddresses = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!userId) {
      setAddresses([])
      return { ok: true }
    }
    let lastError: { message: string } | null = null

    for (let attempt = 0; attempt < 2; attempt++) {
      const { data, error } = await supabase
        .from('addresses')
        .select(ADDRESS_COLUMNS)
        .eq('user_id', userId)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false })

      if (!error) {
        if (currentUserId.current === userId) {
          setAddresses((data as Address[] | null) ?? [])
        }
        return { ok: true }
      }

      lastError = error
      if (attempt === 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 300))
      }
    }

    return { ok: false, error: lastError?.message || 'Could not load saved addresses.' }
  }, [userId])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const load = window.setTimeout(async () => {
      setLoading(true)
      try {
        const [profile, , orderRows] = await Promise.all([
          supabase.from('profiles').select('full_name, email, phone, gender, date_of_birth').eq('id', userId).maybeSingle(),
          loadAddresses(),
          supabase.from('orders').select(ORDER_COLUMNS).order('created_at', { ascending: false }).limit(100),
        ])
        if (cancelled) return

        if (!profile.error) {
          setName(profile.data?.full_name ?? '')
          setEmail(profile.data?.email ?? authEmailRef.current)
          setPhone(profile.data?.phone ?? '')
          setGender(profile.data?.gender ?? '')
          setDateOfBirth(profile.data?.date_of_birth ?? '')
        } else {
          setEmail(authEmailRef.current)
        }

        const initialOrders = !orderRows.error && orderRows.data ? (orderRows.data as OrderSummary[]) : null
        if (initialOrders) setOrders(initialOrders)

        // Only auto-verify recent pending orders (capped at 3) to avoid hammering PayU on login.
        const cutoff = Date.now() - PENDING_CHECK_WINDOW_MS
        const pendingOrders = (initialOrders ?? [])
          .filter((order) => order.status === 'pending_payment' && Date.parse(order.created_at) >= cutoff)
          .slice(0, MAX_AUTO_VERIFY_ORDERS)

        if (pendingOrders.length) {
          await Promise.allSettled(
            pendingOrders.map((order) =>
              supabase.functions.invoke('payu-confirm-payment', { body: { orderId: order.id } }),
            ),
          )
          if (cancelled) return
          const refreshed = await supabase
            .from('orders')
            .select(ORDER_COLUMNS)
            .order('created_at', { ascending: false })
            .limit(100)
          if (!cancelled && !refreshed.error && refreshed.data) {
            setOrders(refreshed.data as OrderSummary[])
          }
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(load)
    }
  }, [loadAddresses, userId])

  const clearDefault = useCallback(async () => {
    if (!userId) return null
    const { error } = await supabase
      .from('addresses')
      .update({ is_default: false })
      .eq('user_id', userId)
      .eq('is_default', true)
    return error
  }, [userId])

  const addAddress = useCallback(
    async (address: NewAddress, makeDefault: boolean) => {
      if (!userId) return { ok: false, error: 'Please sign in first.' }
      if (!isValidPhone(address.phone)) return { ok: false, error: 'Enter a valid mobile number.' }
      const previousDefault = addressesRef.current.find((a) => a.is_default)?.id
      const isDefault = makeDefault || addressesRef.current.length === 0
      if (isDefault && previousDefault) {
        const error = await clearDefault()
        if (error) return { ok: false, error: error.message }
      }
      const { error } = await supabase.from('addresses').insert({ ...address, user_id: userId, is_default: isDefault })
      if (error && isDefault && previousDefault) {
        // Restore previous default if the insert failed.
        await supabase.from('addresses').update({ is_default: true }).eq('id', previousDefault).eq('user_id', userId)
      }
      await loadAddresses()
      return error ? { ok: false, error: error.message } : { ok: true }
    },
    [clearDefault, loadAddresses, userId],
  )

  const updateAddress = useCallback(
    async (id: number, address: NewAddress, makeDefault: boolean) => {
      if (!userId) return { ok: false, error: 'Please sign in first.' }
      if (!isValidPhone(address.phone)) return { ok: false, error: 'Enter a valid mobile number.' }
      const wasDefault = addressesRef.current.find((a) => a.id === id)?.is_default ?? false
      const previousDefault = addressesRef.current.find((a) => a.is_default)?.id
      if (makeDefault && !wasDefault && previousDefault) {
        const error = await clearDefault()
        if (error) return { ok: false, error: error.message }
      }
      const { error } = await supabase
        .from('addresses')
        .update({ ...address, is_default: makeDefault || wasDefault })
        .eq('id', id)
        .eq('user_id', userId)
      if (error && makeDefault && !wasDefault && previousDefault) {
        await supabase.from('addresses').update({ is_default: true }).eq('id', previousDefault).eq('user_id', userId)
      }
      await loadAddresses()
      return error ? { ok: false, error: error.message } : { ok: true }
    },
    [clearDefault, loadAddresses, userId],
  )

  const setDefaultAddress = useCallback(
    async (id: number) => {
      if (!userId) return { ok: false, error: 'Please sign in first.' }
      const previousDefault = addressesRef.current.find((a) => a.is_default)?.id
      const cleared = await clearDefault()
      if (cleared) return { ok: false, error: cleared.message }
      const { error } = await supabase.from('addresses').update({ is_default: true }).eq('id', id).eq('user_id', userId)
      if (error && previousDefault) {
        await supabase.from('addresses').update({ is_default: true }).eq('id', previousDefault).eq('user_id', userId)
      }
      await loadAddresses()
      return error ? { ok: false, error: error.message } : { ok: true }
    },
    [clearDefault, loadAddresses, userId],
  )

  const deleteAddress = useCallback(
    async (id: number) => {
      if (!userId) return { ok: false, error: 'Please sign in first.' }
      const wasDefault = addressesRef.current.find((a) => a.id === id)?.is_default ?? false
      const { error } = await supabase.from('addresses').delete().eq('id', id).eq('user_id', userId)
      if (!error && wasDefault) {
        const replacement = addressesRef.current.find((a) => a.id !== id)
        if (replacement) {
          await supabase.from('addresses').update({ is_default: true }).eq('id', replacement.id).eq('user_id', userId)
        }
      }
      await loadAddresses()
      return error ? { ok: false, error: error.message } : { ok: true }
    },
    [loadAddresses, userId],
  )

  const cancelOrder = useCallback(
    async (id: number) => {
      if (!userId) return { ok: false, error: 'Please sign in first.' }
      const { error } = await supabase.rpc('cancel_order', { p_order_id: id })
      if (error) return { ok: false, error: error.message }
      setOrders((current) =>
        current.map((order) => (order.id === id ? { ...order, status: 'cancelled' } : order)),
      )
      return { ok: true }
    },
    [userId],
  )

  const updateProfile = useCallback(
    async (profile: {
      fullName: string
      phone: string
      gender: '' | 'male' | 'female' | 'other'
      dateOfBirth: string
    }) => {
      if (!userId) return { ok: false, error: 'Please sign in first.' }
      const fullName = profile.fullName.trim()
      if (!fullName) return { ok: false, error: 'Enter your name.' }
      if (profile.phone && !isValidPhone(profile.phone)) {
        return { ok: false, error: 'Enter a valid mobile number, including the country code when needed.' }
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName,
          phone: profile.phone || null,
          gender: profile.gender || null,
          date_of_birth: profile.dateOfBirth || null,
        })
        .eq('id', userId)
      if (error) return { ok: false, error: error.message }

      const { error: authError } = await supabase.auth.updateUser({ data: { full_name: fullName } })
      setName(fullName)
      setPhone(profile.phone)
      setGender(profile.gender)
      setDateOfBirth(profile.dateOfBirth)
      if (authError) {
        return { ok: true, error: 'Profile saved, though account metadata sync failed.' }
      }
      return { ok: true }
    },
    [userId],
  )

  const value = useMemo(
    () => ({
      userId,
      ready,
      name,
      email,
      phone,
      gender,
      dateOfBirth,
      addresses,
      defaultAddress: addresses.find((a) => a.is_default) ?? null,
      orders,
      loading,
      updateProfile,
      addAddress,
      updateAddress,
      setDefaultAddress,
      deleteAddress,
      cancelOrder,
    }),
    [userId, ready, name, email, phone, gender, dateOfBirth, addresses, orders, loading, updateProfile, addAddress, updateAddress, setDefaultAddress, deleteAddress, cancelOrder],
  )

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}
