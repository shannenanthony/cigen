'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import Shell, { SkeletonRows } from '@/components/Shell'
import CountUp from '@/components/CountUp'
import Segmented from '@/components/Segmented'
import GlowOrbs from '@/components/GlowOrbs'
import { supabase } from '@/lib/supabase'
import { money, fmtDateTime, startOfDay, startOfMonth, countsAsSale } from '@/lib/format'

type Order = {
  id: string
  channel: string
  type: string
  status: string
  total: number
  address: string | null
  created_at: string
  items: { name: string; qty: number; price: number }[]
}

const TABS = [
  { key: 'delivery', label: 'Delivery' },
  { key: 'pickup', label: 'Pickup' },
  { key: 'dine_in', label: 'Dine-in' },
]
// The next step for each status, and the label of the button that moves the order forward
const NEXT_STEP: Record<string, { to: string; label: string }> = {
  new: { to: 'preparing', label: 'Start preparing' },
  preparing: { to: 'ready', label: 'Mark ready' },
  ready: { to: 'completed', label: 'Mark completed' },
}

// Stepper: New → Preparing → Ready → Completed. The current step has its own colour.
const STAGES = ['new', 'preparing', 'ready', 'completed']
const STEP_BG = ['#E0612F', '#F4A62A', '#3E8E5A', '#1C1713']
const STEP_FG = ['#fff', '#1C1713', '#fff', '#fff']

const BADGE: Record<string, { bg: string; fg: string }> = {
  new: { bg: '#E0612F', fg: '#fff' },
  preparing: { bg: '#F4A62A', fg: '#1C1713' },
  ready: { bg: '#3E8E5A', fg: '#fff' },
  completed: { bg: '#1C1713', fg: '#fff' },
  cancelled: { bg: '#F6D5D0', fg: '#9b2c1f' },
}

const RANGES = [
  { key: 'today', label: 'Today' },
  { key: 'month', label: 'This month' },
  { key: 'all', label: 'All time' },
]

function Stepper({ status }: { status: string }) {
  const s = (status ?? '').toLowerCase()
  if (s === 'cancelled') {
    return <div className="grow-x h-[3px] rounded-full bg-red-500" />
  }
  const current = STAGES.indexOf(s)
  if (current === -1) return null

  return (
    <div className="flex items-center gap-1.5" role="img" aria-label={`Order status: ${s}`}>
      {STAGES.map((st, i) => (
        <Fragment key={st}>
          {i > 0 && (
            <span
              className="h-[3px] flex-1 rounded-full transition-colors duration-500"
              style={{ background: i <= current ? '#1C1713' : 'rgba(28,23,19,0.12)' }}
            />
          )}
          <span
            className="grid h-[22px] w-[22px] place-items-center rounded-full border text-[11px] transition-colors duration-500"
            style={
              i < current
                ? { background: '#1C1713', color: '#fff', borderColor: '#1C1713' }
                : i === current
                  ? { background: STEP_BG[i], color: STEP_FG[i], borderColor: STEP_BG[i] }
                  : { color: 'rgba(28,23,19,0.5)', borderColor: 'rgba(28,23,19,0.3)' }
            }
          >
            {i + 1}
          </span>
        </Fragment>
      ))}
    </div>
  )
}

function ago(iso: string, now: Date | null) {
  if (!now) return ''
  const m = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min`
  if (m < 24 * 60) return `${Math.floor(m / 60)} h`
  return fmtDateTime(iso)
}

function hourLabel(h: number) {
  if (h === 0) return '12a'
  if (h < 12) return `${h}a`
  if (h === 12) return '12p'
  return `${h - 12}p`
}

function compactMoney(v: number) {
  return v >= 1000 ? `₹${+(v / 1000).toFixed(1)}k` : `₹${v}`
}

// A tidy chart step (1, 2, 2.5, 5, 10 × a power of ten) so the axis labels look round
function niceStep(raw: number) {
  if (raw <= 0) return 250
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const n = raw / mag
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag
}

const PLOT_H = 200

export default function OrdersPage() {
  const [clock, setClock] = useState<Date | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [tab, setTab] = useState('delivery')
  const [range, setRange] = useState('today')
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const knownRef = useRef<Set<string> | null>(null)

  // The clock is read after mount (Next.js forbids reading it while building the page)
  useEffect(() => {
    setClock(new Date())
    const t = setInterval(() => setClock(new Date()), 30000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) {
        setError(error.message)
      } else {
        const list = data as Order[]
        setOrders(list)
        // The first load just records what is already there; later loads flag brand-new orders
        if (knownRef.current === null) {
          knownRef.current = new Set(list.map((o) => o.id))
        } else {
          const known = knownRef.current
          const added = list.filter((o) => !known.has(o.id)).map((o) => o.id)
          if (added.length) {
            added.forEach((id) => known.add(id))
            setFresh((prev) => new Set([...Array.from(prev), ...added]))
          }
        }
      }
      setLoading(false)
    }
    load()
    // Check for new orders every 15 seconds
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [])

  async function setStatus(id: string, status: string) {
    setActionError('')
    const before = orders
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)))
    const { error } = await supabase.from('orders').update({ status }).eq('id', id)
    if (error) {
      setOrders(before)
      setActionError(error.message + ' (see the SQL step: changing status needs a permission policy)')
    }
  }

  const ready = !loading && !!clock
  const from = !clock ? null : range === 'today' ? startOfDay(clock) : range === 'month' ? startOfMonth(clock) : null
  const inRange = orders.filter((o) => !from || new Date(o.created_at) >= from)
  const inTab = inRange.filter((o) => o.type === tab)
  const shown = inTab
  const total = shown.filter((o) => countsAsSale(o.status)).reduce((s, o) => s + Number(o.total || 0), 0)

  const countOf = (status: string) => inTab.filter((o) => o.status === status).length
  const newCount = countOf('new')
  const preparingCount = countOf('preparing')
  const readyCount = countOf('ready')
  const waterPx = 28 + Math.min(preparingCount, 8) * 6 // more orders cooking = fuller pot

  // ----- Sales by hour (today, for the selected tab) -----
  const todayStart = clock ? startOfDay(clock) : null
  const todayOrders = todayStart
    ? orders.filter((o) => o.type === tab && countsAsSale(o.status) && new Date(o.created_at) >= todayStart)
    : []
  const hrs = todayOrders.map((o) => new Date(o.created_at).getHours())
  const firstH = Math.min(11, ...hrs)
  const lastH = Math.max(22, ...hrs)
  const buckets = Array.from({ length: lastH - firstH + 1 }, (_, i) => ({ hour: firstH + i, sales: 0, count: 0 }))
  todayOrders.forEach((o) => {
    const b = buckets[new Date(o.created_at).getHours() - firstH]
    b.sales += Number(o.total || 0)
    b.count += 1
  })
  const maxSales = Math.max(0, ...buckets.map((b) => b.sales))
  const step = niceStep(maxSales / 4)
  const axisMax = step * 4
  const peakIdx = maxSales > 0 ? buckets.findIndex((b) => b.sales === maxSales) : -1
  const todaySales = buckets.reduce((s, b) => s + b.sales, 0)
  const todayCount = todayOrders.length

  const tabOptions = TABS.map((t) => ({ ...t, count: inRange.filter((o) => o.type === t.key).length }))

  return (
    <Shell title="Orders">
      <div className="rise flex flex-wrap items-center justify-between gap-3 mb-6">
        <Segmented options={tabOptions} value={tab} onChange={setTab} />
        <Segmented options={RANGES} value={range} onChange={setRange} />
      </div>

      {/* Status tiles */}
      <div className="rise grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6" style={{ '--d': '60ms' } as React.CSSProperties}>
        <div className="flex h-[132px] flex-col justify-between rounded-[28px] bg-[#E0612F] p-6 text-white">
          <span className="text-sm opacity-90">New orders</span>
          <span className="font-display text-[52px] font-semibold leading-none">
            <CountUp key={`n-${newCount}`} value={newCount} duration={500} />
          </span>
        </div>

        {/* Preparing: boiling water, the more orders cooking the fuller the pot */}
        <div className="relative h-[132px] overflow-hidden rounded-[28px] bg-[#1C1713] text-white">
          <div
            className="absolute inset-x-0 bottom-0 transition-[height] duration-700"
            style={{ height: waterPx, background: 'linear-gradient(180deg,#D4561F,#8F2F12)' }}
          />
          <div
            className="absolute left-0 h-[10px] w-full overflow-hidden transition-[bottom] duration-700"
            style={{ bottom: waterPx - 1 }}
          >
            <svg className="wave block h-[10px] w-[200%]" viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 5 Q12.5 0 25 5 T50 5 T75 5 T100 5 T125 5 T150 5 T175 5 T200 5 V10 H0 Z" fill="#D4561F" />
            </svg>
          </div>
          {[
            ['14%', 7, '0s', '2.2s'],
            ['27%', 10, '.7s', '2.8s'],
            ['41%', 6, '1.3s', '2s'],
            ['56%', 9, '.3s', '2.6s'],
            ['71%', 7, '1.7s', '2.3s'],
            ['84%', 11, '1s', '3s'],
          ].map(([left, size, delay, dur], i) => (
            <span
              key={i}
              className="bubble"
              style={{ left: left as string, width: size as number, height: size as number, animationDelay: delay as string, animationDuration: dur as string }}
            />
          ))}
          <div className="absolute inset-0 flex flex-col justify-between p-6">
            <span className="text-sm text-white/80">Preparing</span>
            <span className="font-display text-[52px] font-semibold leading-none">
              <CountUp key={`p-${preparingCount}`} value={preparingCount} duration={500} />
            </span>
          </div>
        </div>

        {/* Ready: check with soft ripples */}
        <div className="relative flex h-[132px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#E4DAC0] p-6">
          <span className="text-sm text-[#1C1713]/60">Ready to go</span>
          <span className="font-display text-[52px] font-semibold leading-none">
            <CountUp key={`r-${readyCount}`} value={readyCount} duration={500} />
          </span>
          <div className="absolute right-[30px] top-[44px] h-11 w-11">
            <span className="ripple" />
            <span className="ripple" style={{ animationDelay: '1.3s' }} />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-[#3E8E5A]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
          </div>
        </div>
      </div>

      {ready && !error && (
        <div className="rise mb-5 flex items-baseline gap-3" style={{ '--d': '100ms' } as React.CSSProperties}>
          <span className="font-mono font-semibold text-2xl">
            <CountUp key={`${tab}-${range}-${total}`} value={total} format={(n) => money(n)} duration={600} />
          </span>
          <span className="text-navy/55">from {shown.length} {tab === 'dine_in' ? 'dine-in' : tab} orders</span>
        </div>
      )}

      {!ready && !error && <SkeletonRows count={4} />}
      {error && <p className="text-red-600">{error}</p>}
      {actionError && <p className="text-red-600 mb-4">{actionError}</p>}
      {ready && !error && shown.length === 0 && (
        <div className="rise rounded-[28px] border border-dashed border-navy/20 p-10 text-center text-navy/55">
          No orders here yet.
        </div>
      )}

      {ready && (
        <div key={`${tab}-${range}`} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {shown.map((o, i) => {
            const badge = BADGE[(o.status ?? '').toLowerCase()] ?? { bg: '#E4DAC0', fg: '#1C1713' }
            const isNew = fresh.has(o.id)
            return (
              <article
                key={o.id}
                style={{ '--d': `${Math.min(i, 10) * 45}ms` } as React.CSSProperties}
                className={`${isNew ? 'order-new' : 'rise'} lift flex flex-col gap-3.5 rounded-[28px] border border-transparent bg-[#FBF6E8] p-6`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[15px] font-medium">#{String(o.id).slice(0, 8)}</span>
                  <span
                    className="rounded-full px-3 py-1 text-[13px] capitalize"
                    style={{ background: badge.bg, color: badge.fg }}
                  >
                    {o.status} · {ago(o.created_at, clock)}
                  </span>
                </div>

                <p className="font-display text-2xl font-semibold capitalize leading-tight">{o.channel} order</p>

                <ul className="text-sm leading-relaxed text-navy/70">
                  {o.items.map((it, k) => (
                    <li key={k}>
                      <span className="text-navy/45">{it.qty}×</span> {it.name}
                    </li>
                  ))}
                </ul>

                {o.type === 'delivery' && o.address && (
                  <p className="text-sm text-navy/70">Deliver to: {o.address}</p>
                )}

                <Stepper key={o.status} status={o.status} />

                <div className="mt-auto flex items-center justify-between gap-3 pt-1">
                  <div>
                    <p className="font-mono text-xl font-medium">{money(o.total)}</p>
                    {(o.status === 'new' || o.status === 'preparing') && (
                      <button
                        onClick={() => setStatus(o.id, 'cancelled')}
                        className="mt-1 text-xs text-navy/45 transition-colors hover:text-red-600"
                      >
                        Cancel order
                      </button>
                    )}
                  </div>
                  {NEXT_STEP[o.status] && (
                    <button
                      onClick={() => setStatus(o.id, NEXT_STEP[o.status].to)}
                      className="pill-btn flex h-12 items-center gap-3.5 rounded-full bg-[#1C1713] pl-[22px] pr-1.5 text-[15px] text-white"
                    >
                      {NEXT_STEP[o.status].label}
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-marigold">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1C1108" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M7 17L17 7M8 7h9v9" />
                        </svg>
                      </span>
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Sales by hour: frosted glass over a warm backdrop */}
      {ready && !error && (
        <section className="rise relative mt-4 overflow-hidden rounded-[28px] bg-[#24150d] p-6 text-white" style={{ '--d': '120ms' } as React.CSSProperties}>
          <GlowOrbs />
          <div className="absolute inset-0 bg-[#140a05]/40" />

          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.14em] text-white/75">Today · sales by hour</p>
              <p className="mt-1.5 font-mono text-[40px] font-semibold leading-none text-marigold">
                <CountUp key={`ts-${tab}-${todaySales}`} value={todaySales} format={(n) => money(n)} duration={700} />
              </p>
              <p className="mt-1.5 text-sm text-white/80">
                {todayCount} {tab === 'dine_in' ? 'dine-in' : tab} orders so far
              </p>
            </div>
            <div className="flex flex-col items-end gap-2">
              {peakIdx >= 0 && (
                <span className="rounded-full border border-white/55 px-3.5 py-1.5 text-xs uppercase tracking-[0.1em]">
                  Peak · {hourLabel(buckets[peakIdx].hour).replace('a', ' am').replace('p', ' pm')} · {buckets[peakIdx].count} orders · {money(buckets[peakIdx].sales)}
                </span>
              )}
              <span className="text-xs text-white/70">Bar height = sales · number on top = orders</span>
            </div>
          </div>

          <div className="relative mt-5 flex flex-col gap-2 rounded-[22px] border border-white/35 bg-white/12 px-5 pb-4 pt-5 backdrop-blur-[18px]" style={{ boxShadow: 'inset 1px 1px 0 rgba(255,255,255,.45)' }}>
            <div className="flex gap-2.5">
              <div className="relative w-11 shrink-0 font-mono text-[11px] text-white/80" style={{ height: PLOT_H }}>
                {[0, 1, 2, 3, 4].map((t) => (
                  <span key={t} className="absolute right-0" style={{ top: PLOT_H - (t * PLOT_H) / 4 - 7 }}>
                    {compactMoney(step * t)}
                  </span>
                ))}
              </div>
              <div className="relative flex-1" style={{ height: PLOT_H }}>
                {[0, 1, 2, 3, 4].map((t) => (
                  <div
                    key={t}
                    className="absolute inset-x-0 h-px"
                    style={{ bottom: Math.min((t * PLOT_H) / 4, PLOT_H - 1), background: t === 0 ? 'rgba(255,255,255,.4)' : 'rgba(255,255,255,.16)' }}
                  />
                ))}
                <div className="absolute inset-0 flex items-end gap-2.5">
                  {buckets.map((b, i) => (
                    <div key={b.hour} className="flex flex-1 flex-col items-center justify-end gap-1" style={{ height: PLOT_H }}>
                      <span className="font-mono text-xs">{b.count > 0 ? b.count : ''}</span>
                      <div
                        className="bar grow-y w-full max-w-[46px] rounded-t-[10px] rounded-b-[4px]"
                        title={`${hourLabel(b.hour)}: ${money(b.sales)} from ${b.count} orders`}
                        style={{
                          height: b.sales > 0 ? Math.max(4, Math.round((b.sales / axisMax) * PLOT_H)) : 0,
                          background: i === peakIdx ? '#F4A62A' : 'rgba(255,255,255,.55)',
                          '--d': `${i * 50}ms`,
                        } as React.CSSProperties}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex gap-2.5 pl-[54px]">
              {buckets.map((b) => (
                <span key={b.hour} className="flex-1 text-center text-xs text-white/80">
                  {hourLabel(b.hour)}
                </span>
              ))}
            </div>
          </div>
        </section>
      )}
    </Shell>
  )
}
