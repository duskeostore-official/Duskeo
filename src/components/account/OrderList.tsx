import { useState } from 'react'
import { orderHref, ROUTES } from '../../constants/routes'
import { useAccount } from '../../context/account/useAccount'
import { rupees } from '../../utils/format'
import { formatDate, ORDER_STATUS } from '../../utils/orders'

interface OrderListProps {
  /** Show only the newest orders up to this many, with a "view all" link. */
  limit?: number
  /** Called when a link is used (e.g. to close the panel it sits in). */
  onNavigate?: () => void
}

/** Customer's orders, newest first; each one opens its detail page. */
export function OrderList({ limit, onNavigate }: OrderListProps) {
  const account = useAccount()
  const [cancellingId, setCancellingId] = useState<number | null>(null)
  const [cancelError, setCancelError] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'cancelled'>('all')

  const sourceOrders = limit
    ? account.orders.filter((order) => order.status !== 'cancelled')
    : filter === 'active'
      ? account.orders.filter((order) => order.status !== 'cancelled')
      : filter === 'cancelled'
        ? account.orders.filter((order) => order.status === 'cancelled')
        : account.orders

  const visible = limit ? sourceOrders.slice(0, limit) : sourceOrders

  const cancelOrder = async (id: number, orderNumber: string) => {
    if (!window.confirm(`Cancel unpaid order ${orderNumber}?`)) return
    setCancellingId(id)
    setCancelError('')
    try {
      const result = await account.cancelOrder(id)
      if (!result.ok) setCancelError(`Could not cancel ${orderNumber}: ${result.error}`)
    } catch (error) {
      setCancelError(`Could not cancel ${orderNumber}: ${error instanceof Error ? error.message : 'Please try again.'}`)
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <>
      {!limit && account.orders.length > 0 && (
        <div className="acct-chips" role="tablist" aria-label="Filter orders" style={{ marginBottom: 14 }}>
          {(['all', 'active', 'cancelled'] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={filter === key ? 'active' : ''}
              onClick={() => setFilter(key)}
            >
              {key.toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {sourceOrders.length === 0 ? (
        <p className="acct-empty">
          {account.loading ? 'Loading…' : filter === 'cancelled' ? 'No cancelled orders.' : 'No orders yet.'}
        </p>
      ) : (
        <ul className="acct-list">
          {visible.map((order) => (
            <li key={order.id}>
              <div className="acct-order-entry">
                <a className="acct-card acct-order" href={orderHref(order.id)} onClick={onNavigate}>
                  <div>
                    <strong>{order.order_number}</strong>
                    <span className="acct-label">
                      {formatDate(order.created_at)} · {order.item_count} item{order.item_count === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="acct-order-side">
                    <strong>{rupees(order.total_paise / 100)}</strong>
                    <span className={`acct-badge is-${order.status}`}>{ORDER_STATUS[order.status]}</span>
                  </div>
                </a>
                {order.status === 'pending_payment' && (
                  <button
                    type="button"
                    className="acct-order-cancel"
                    disabled={cancellingId !== null}
                    onClick={() => void cancelOrder(order.id, order.order_number)}
                  >
                    {cancellingId === order.id ? 'CANCELLING…' : 'CANCEL UNPAID ORDER'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {cancelError && <p className="acct-order-cancel-error" role="alert">{cancelError}</p>}
      {limit && account.orders.length > limit && (
        <a className="acct-view-all" href={ROUTES.orders} onClick={onNavigate}>
          VIEW ALL ORDERS ({account.orders.length}) →
        </a>
      )}
    </>
  )
}
