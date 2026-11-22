import { BadgeCheck, CircleX, Clock3, PackageCheck, Truck } from 'lucide-react'
import type { OrderStatus } from './orderStore'
import { statusLabel } from './orderUi'

const icons = { pending: Clock3, confirmed: BadgeCheck, shipped: Truck, delivered: PackageCheck, cancelled: CircleX }
export default function OrderStatusBadge({ status, en }: { status: OrderStatus; en: boolean }) {
  const Icon = icons[status]
  return <span className="admin-status admin-order-status"><Icon size={15} aria-hidden="true" /><span>{statusLabel[status][en ? 1 : 0]}</span></span>
}
