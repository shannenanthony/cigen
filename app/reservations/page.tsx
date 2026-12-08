'use client'

import { useEffect, useState } from 'react'
import Shell, { SkeletonRows } from '@/components/Shell'
import Segmented from '@/components/Segmented'
import CountUp from '@/components/CountUp'
import { supabase } from '@/lib/supabase'
import { useNow } from '@/lib/useNow'
import { fmtTime, startOfDay, DAY_MS } from '@/lib/format'

type Reservation = {
  id: string
  channel: string | null
  party_size: number
  reserved_for: string
  notes: string | null
  status?: string | null
  customers?: { name: string | null; phone: string | null } | null
}

const TABS = [
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
  { key: 'cancelled', label: 'Cancelled' },
]

export default function ReservationsPage() {
  const now = useNow()
  const [rows, setRows] = useState<Reservation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('today')

  useEffect(() => {
    async function load() {
      // Try to include the customer's name and phone; fall back to plain rows if that is not allowed
      let res: { data: unknown; error: { message: string } | null } = await supabase
        .from('reservations')
        .select('*, customers(name, phone)')
        .order('reserved_for', { ascending: true })
      if (res.error) {
        res = await supabase.from('reservations').select('*').order('reserved_for', { ascending: true })
      }
      if (res.error) setError(res.error.message)
      else setRows(res.data as Reservation[])
      setLoading(false)
    }
    load()
  }, [])

  const ready = !loading && !!now
  const dayStart = now ? startOfDay(now).getTime() : 0
  const dayEnd = dayStart + DAY_MS
  const t = (r: Reservation) => new Date(r.reserved_for).getTime()

  const active = rows.filter((r) => r.status !== 'cancelled')
  const today = active.filter((r) => t(r) >= dayStart && t(r) < dayEnd)
  const upcoming = active.filter((r) => t(r) >= dayEnd)
  const past = active.filter((r) => t(r) < dayStart).reverse()
  const cancelled = rows.filter((r) => r.status === 'cancelled')
  const lists: Record<string, Reservation[]> = { today, upcoming, past, cancelled }
  const shown = ready ? lists[tab] : []
  const guestTotal = shown.reduce((s, r) => s + Number(r.party_size || 0), 0)

  // The next booking still to come today (shown on the third tile)
  const nowMs = now ? now.getTime() : 0
  const next = today.find((r) => t(r) >= nowMs)

  const options = TABS.map((x) => ({ ...x, count: ready ? lists[x.key].length : 0 }))

  return (
    <Shell title="Reservations">
      <div className="rise mb-6 flex flex-wrap items-center justify-between gap-3">
        <Segmented options={options} value={tab} onChange={setTab} />
      </div>

      {/* Summary tiles */}
      <div className="rise mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3" style={{ '--d': '60ms' } as React.CSSProperties}>
        <div className="flex h-[120px] flex-col justify-between rounded-[28px] bg-[#E0612F] p-6 text-white">
          <span className="text-sm opacity-90">Bookings</span>
          <span className="font-display text-[44px] font-semibold leading-none">
            <CountUp key={`b-${tab}-${shown.length}`} value={shown.length} duration={500} />
          </span>
        </div>
        <div className="flex h-[120px] flex-col justify-between rounded-[28px] bg-[#1C1713] p-6 text-white">
          <span className="text-sm text-white/70">Guests</span>
          <span className="font-display text-[44px] font-semibold leading-none text-marigold">
            <CountUp key={`g-${tab}-${guestTotal}`} value={guestTotal} duration={500} />
          </span>
        </div>
        <div className="flex h-[120px] flex-col justify-between rounded-[28px] bg-[#E4DAC0] p-6">
          <span className="text-sm text-[#1C1713]/60">Next booking today</span>
          <span className="font-mono text-[34px] font-semibold leading-none">{ready && next ? fmtTime(next.reserved_for) : '—'}</span>
        </div>
      </div>

      {!ready && !error && <SkeletonRows count={3} height="h-24" />}
      {error && <p className="text-red-600">{error}</p>}
      {ready && !error && shown.length === 0 && (
        <div className="rise rounded-[28px] border border-dashed border-navy/20 p-10 text-center text-navy/55">
          No reservations here.
        </div>
      )}

      <div key={tab} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {shown.map((r, i) => {
          const d = new Date(r.reserved_for)
          return (
            <div
              key={r.id}
              style={{ '--d': `${Math.min(i, 10) * 45}ms` } as React.CSSProperties}
              className={`rise lift flex items-center gap-5 rounded-[28px] border border-transparent bg-[#FBF6E8] p-4 pr-6 ${r.status === 'cancelled' ? 'opacity-60' : ''}`}
            >
              <div className="w-[68px] shrink-0 rounded-[20px] bg-[#1C1713] py-2.5 text-center text-white">
                <p className="font-display text-2xl font-bold leading-none">{d.getDate()}</p>
                <p className="mt-1 text-[11px] uppercase tracking-widest text-marigold">
                  {d.toLocaleDateString('en-IN', { month: 'short' })}
                </p>
              </div>

              <div className="min-w-0 flex-1">
                <p className="font-display text-xl font-semibold leading-tight">
                  {r.customers?.name || r.customers?.phone || 'Guest'}
                  {r.status === 'cancelled' && (
                    <span className="ml-2 rounded-full bg-[#1C1713] px-2 py-0.5 align-middle text-[11px] font-normal text-white">Cancelled</span>
                  )}
                </p>
                <p className="mt-0.5 text-sm text-navy/65">
                  <span className="font-mono">{fmtTime(r.reserved_for)}</span>
                  {r.channel && <span className="capitalize"> · via {r.channel}</span>}
                </p>
                {r.notes && <p className="mt-1.5 text-sm text-navy/75">Note: {r.notes}</p>}
              </div>

              <div className="shrink-0 rounded-full bg-[#E4DAC0] px-4 py-2 text-center">
                <p className="font-mono text-2xl font-semibold leading-none">{r.party_size}</p>
                <p className="mt-1 text-[11px] uppercase tracking-widest text-navy/55">guests</p>
              </div>
            </div>
          )
        })}
      </div>
    </Shell>
  )
}
