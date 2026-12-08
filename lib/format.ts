// Change this one line if your currency is different (e.g. '$', '€', 'Rs ')
export const CURRENCY = '₹'

export function money(n: number | string | null | undefined) {
  const v = Number(n ?? 0)
  return `${CURRENCY}${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

// Every date helper takes the current time as an argument (from useNow),
// so nothing reads the clock while Next.js is building the page.
export function startOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

export function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

export function startOfNextMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 1)
}

export const DAY_MS = 24 * 60 * 60 * 1000

export function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
}

// Cancelled orders should not count towards sales
export function countsAsSale(status: string | null | undefined) {
  return (status ?? '').toLowerCase() !== 'cancelled'
}

// Colours for the order status pills
export function statusStyle(status: string | null | undefined) {
  switch ((status ?? '').toLowerCase()) {
    case 'new':
      return 'bg-[#F4A62A]/20 text-[#8a5a00]'
    case 'preparing':
      return 'bg-blue-100 text-blue-800'
    case 'ready':
    case 'completed':
    case 'delivered':
      return 'bg-emerald-100 text-emerald-800'
    case 'cancelled':
      return 'bg-red-100 text-red-700'
    default:
      return 'bg-slate-200 text-slate-700'
  }
}
