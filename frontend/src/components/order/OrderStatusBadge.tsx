import { CheckCircle2, Clock, PackageCheck, Truck, XCircle } from 'lucide-react'
import { orderStatusLabel, paymentStatusLabel } from '../../lib/format'
import type { OrderStatus, PaymentStatus } from '../../lib/types'
import { cn } from '../../lib/utils'

const STATUS_STYLES: Record<OrderStatus, string> = {
  pending: 'bg-amber-50 text-amber-900 ring-amber-700/20',
  processing: 'bg-sky-50 text-sky-900 ring-sky-700/20',
  shipped: 'bg-violet-50 text-violet-900 ring-violet-700/20',
  delivered: 'bg-accent-50 text-accent-900 ring-accent-600/25',
  cancelled: 'bg-stone-100 text-stone-700 ring-stone-500/20',
}

const STATUS_ICONS = {
  pending: Clock,
  processing: PackageCheck,
  shipped: Truck,
  delivered: CheckCircle2,
  cancelled: XCircle,
} satisfies Record<OrderStatus, typeof Clock>

interface OrderStatusBadgeProps {
  status: OrderStatus
  className?: string
}

export function OrderStatusBadge({ status, className }: OrderStatusBadgeProps) {
  const Icon = STATUS_ICONS[status]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        STATUS_STYLES[status],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {orderStatusLabel(status)}
    </span>
  )
}

const PAYMENT_STYLES: Record<PaymentStatus, string> = {
  pending: 'bg-sand text-ink-soft ring-ink/10',
  paid: 'bg-accent-50 text-accent-900 ring-accent-600/25',
}

const WAIVED_PAYMENT_STYLE = 'bg-stone-100 text-stone-700 ring-stone-500/20'

interface PaymentStatusBadgeProps {
  status: PaymentStatus
  /** Cancelled orders keep payment pending in the API because nothing was charged. */
  orderStatus?: OrderStatus
  className?: string
}

export function PaymentStatusBadge({ status, orderStatus, className }: PaymentStatusBadgeProps) {
  const waived = orderStatus === 'cancelled' && status === 'pending'

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        waived ? WAIVED_PAYMENT_STYLE : PAYMENT_STYLES[status],
        className,
      )}
    >
      {waived ? 'No payment due' : paymentStatusLabel(status)}
    </span>
  )
}
