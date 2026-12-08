'use client'

import { useEffect, useState } from 'react'
import Shell, { StatCard, SkeletonRows } from '@/components/Shell'
import GlassChart from '@/components/GlassChart'
import { supabase } from '@/lib/supabase'
import { useNow } from '@/lib/useNow'
import { money, startOfDay, startOfMonth, startOfNextMonth, countsAsSale, DAY_MS } from '@/lib/format'

type OrderRow = { total: number; type: string; status: string; created_at: string }
type ResRow = { reserved_for: string; party_size: number }

const int = (n: number) => String(Math.round(n))
const cash = (n: number) => money(n)

export default function Overview() {
  const now = useNow()
  const [orders, setOrders] = useState<OrderRow[]>([])
  const [reservations, setReservations] = useState<ResRow[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const o = await supabase.from('orders').select('total, type, status, created_at')
      const r = await supabase.from('reservations').select('*')
      if (o.error) setError(o.error.message)
      else if (r.error) setError(r.error.message)
      else {
        setOrders(o.data as OrderRow[])
        setReservations((r.data as (ResRow & { status?: string | null })[]).filter((x) => x.status !== 'cancelled'))
      }
      setLoading(false)
    }
    load()
  }, [])

  const ready = !loading && !!now && !error

  let content: React.ReactNode = null
  if (ready && now) {
    const dayStart = startOfDay(now)
    const dayEnd = new Date(dayStart.getTime() + DAY_MS)
    const monthStart = startOfMonth(now)
    const monthEnd = startOfNextMonth(now)

    const sales = orders.filter((o) => countsAsSale(o.status))
    const inRange = (iso: string, a: Date, b: Date) => {
      const t = new Date(iso).getTime()
      return t >= a.getTime() && t < b.getTime()
    }
    const sum = (rows: OrderRow[]) => rows.reduce((s, o) => s + Number(o.total || 0), 0)

    const todayOrders = sales.filter((o) => inRange(o.created_at, dayStart, dayEnd))
    const monthOrders = sales.filter((o) => inRange(o.created_at, monthStart, monthEnd))

    const types = [
      { key: 'delivery', label: 'Delivery', color: '#E0612F' },
      { key: 'pickup', label: 'Pickup', color: '#1C1713' },
      { key: 'dine_in', label: 'Dine-in', color: '#F4A62A' },
    ].map((t) => {
      const rows = monthOrders.filter((o) => o.type === t.key)
      return { ...t, count: rows.length, total: sum(rows) }
    })
    const monthTotal = sum(monthOrders)

    // "Bookings" = tables booked FOR that day / month
    const todayBookings = reservations.filter((r) => inRange(r.reserved_for, dayStart, dayEnd))
    const monthBookings = reservations.filter((r) => inRange(r.reserved_for, monthStart, monthEnd))
    const guests = (rows: ResRow[]) => rows.reduce((s, r) => s + Number(r.party_size || 0), 0)

    // Last 7 days of sales for the chart
    const days = Array.from({ length: 7 }, (_, k) => {
      const i = 6 - k
      const start = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() - i)
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1)
      const total = sum(sales.filter((o) => inRange(o.created_at, start, end)))
      return {
        label: i === 0 ? 'Today' : start.toLocaleDateString('en-IN', { weekday: 'short' }),
        total,
        today: i === 0,
      }
    })
    const weekTotal = days.reduce((s, d) => s + d.total, 0)
    const best = days.reduce((a, d) => (d.total > a.total ? d : a), days[0])
    const compact = (v: number) => (v >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(v))

    content = (
      <div className="space-y-10">
        <section>
          <h2 className="font-display font-semibold text-2xl mb-4">Sales</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard tone="orange" mono label="Sales today" value={sum(todayOrders)} format={cash} sub={`${todayOrders.length} orders`} delay={0} />
            <StatCard tone="dark" mono label="Sales this month" value={monthTotal} format={cash} sub={`${monthOrders.length} orders`} delay={70} />
            <StatCard tone="beige" mono label="All-time sales" value={sum(sales)} format={cash} sub={`${sales.length} orders`} delay={140} />
            <StatCard
              tone="cream"
              mono
              label="Avg order (month)"
              value={monthOrders.length ? monthTotal / monthOrders.length : 0}
              format={cash}
              delay={210}
            />
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <GlassChart
              eyebrow="Last 7 days · daily sales"
              total={weekTotal}
              caption={`${sales.filter((o) => inRange(o.created_at, new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() - 6), dayEnd)).length} orders this week`}
              pill={best.total > 0 ? `Best day · ${best.label} · ${money(best.total)}` : undefined}
              hint="Bar height = sales for that day"
              bars={days.map((d) => ({
                label: d.label,
                value: d.total,
                top: d.total ? compact(d.total) : '',
                highlight: d.today,
              }))}
              delay={250}
            />
          </div>

          <div className="rise lg:col-span-2 rounded-[28px] bg-[#FBF6E8] p-6" style={{ '--d': '320ms' } as React.CSSProperties}>
            <h2 className="font-display font-semibold text-2xl">This month by type</h2>
            <p className="text-sm text-navy/55 mb-6">Where your sales come from</p>
            <div className="space-y-6">
              {types.map((t, i) => {
                const pct = monthTotal ? (t.total / monthTotal) * 100 : 0
                return (
                  <div key={t.key}>
                    <div className="flex justify-between items-baseline mb-2">
                      <span className="font-medium">{t.label}</span>
                      <span className="font-mono text-sm">{money(t.total)}</span>
                    </div>
                    <div className="h-3 rounded-full bg-[#E4DAC0] overflow-hidden">
                      <div
                        className="grow-x h-full rounded-full"
                        style={{ width: `${pct}%`, background: t.color, '--d': `${400 + i * 120}ms` } as React.CSSProperties}
                      />
                    </div>
                    <p className="text-xs text-navy/55 mt-1.5">
                      {t.count} orders · {Math.round(pct)}%
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section>
          <h2 className="font-display font-semibold text-2xl mb-4">Table bookings</h2>
          <div className="grid grid-cols-2 gap-4 max-w-2xl">
            <StatCard tone="dark" label="Bookings today" value={todayBookings.length} format={int} sub={`${guests(todayBookings)} guests`} delay={0} />
            <StatCard tone="beige" label="Bookings this month" value={monthBookings.length} format={int} sub={`${guests(monthBookings)} guests`} delay={70} />
          </div>
        </section>
      </div>
    )
  }

  return (
    <Shell title="Overview">
      {!ready && !error && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-[150px] !rounded-[28px]" />
            ))}
          </div>
          <SkeletonRows count={2} height="h-48" />
        </div>
      )}
      {error && <p className="text-red-600">{error}</p>}
      {content}
    </Shell>
  )
}
