'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

type Order = {
  id: string
  channel: string
  type: string
  status: string
  address: string | null
  created_at: string
  items: { name: string; qty: number }[] | null
}

const COLUMNS = [
  { status: 'new', title: 'New', color: '#E0612F', fg: '#fff', next: 'preparing', button: 'Start cooking' },
  { status: 'preparing', title: 'Cooking', color: '#F4A62A', fg: '#1C1713', next: 'ready', button: 'Mark ready' },
  { status: 'ready', title: 'Ready', color: '#3E8E5A', fg: '#fff', next: 'completed', button: 'Handed over' },
]
const TYPE_LABEL: Record<string, string> = { delivery: 'Delivery', pickup: 'Pickup', dine_in: 'Dine-in' }

function minutesAgo(iso: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000))
}

export default function KitchenScreen() {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [me, setMe] = useState<{ restaurantId: string; name: string; manager: boolean } | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [error, setError] = useState('')
  const [now, setNow] = useState(0) // set in the browser: Next.js cannot read the clock while building
  const [sound, setSound] = useState(false)
  const audioRef = useRef<AudioContext | null>(null)
  const seen = useRef<Set<string> | null>(null)
  const soundRef = useRef(false)
  soundRef.current = sound

  // Sign-in check
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        router.replace('/kitchen/login')
        return
      }
      const { data: rows } = await supabase
        .from('restaurant_members')
        .select('restaurant_id, role, full_name, active')
        .eq('user_id', session.user.id)
        .limit(1)
      const m = rows?.[0]
      if (!m || m.active === false) {
        await supabase.auth.signOut()
        router.replace('/kitchen/login')
        return
      }
      setMe({
        restaurantId: m.restaurant_id,
        name: m.full_name ?? '',
        manager: m.role !== 'kitchen' && m.role !== 'waiter',
      })
      setReady(true)
    })
  }, [router])

  function beep() {
    const ctx = audioRef.current
    if (!ctx) return
    ;[880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'sine'
      o.frequency.value = f
      const t = ctx.currentTime + i * 0.18
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.4, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
      o.connect(g).connect(ctx.destination)
      o.start(t)
      o.stop(t + 0.65)
    })
  }

  function toggleSound() {
    if (!sound) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audioRef.current = audioRef.current ?? new Ctx()
      audioRef.current.resume()
      beep()
    }
    setSound(!sound)
  }

  const load = useCallback(async () => {
    if (!me) return
    const { data, error: err } = await supabase
      .from('orders')
      .select('id, channel, type, status, address, created_at, items')
      .eq('restaurant_id', me.restaurantId)
      .in('status', ['new', 'preparing', 'ready'])
      .order('created_at', { ascending: true })
      .limit(100)
    if (err) {
      setError('Could not load orders. Check your internet connection.')
      return
    }
    setError('')
    const list = (data ?? []) as Order[]
    const ids = new Set(list.map((o) => o.id))
    if (seen.current && soundRef.current) {
      for (const o of list) {
        if (o.status === 'new' && !seen.current.has(o.id)) {
          beep()
          break
        }
      }
    }
    seen.current = ids
    setOrders(list)
  }, [me])

  useEffect(() => {
    if (!ready) return
    load()
    const poll = setInterval(load, 5000)
    setNow(Date.now())
    const tick = setInterval(() => setNow(Date.now()), 15000)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
    }
  }, [ready, load])

  async function advance(id: string, to: string) {
    // update the screen straight away, then save
    setOrders((prev) => (to === 'completed' ? prev.filter((o) => o.id !== id) : prev.map((o) => (o.id === id ? { ...o, status: to } : o))))
    const { error: err } = await supabase.from('orders').update({ status: to }).eq('id', id)
    if (err) {
      setError('Could not update that order. Try again.')
      load()
    }
  }

  async function signOut() {
    await supabase.auth.signOut()
    router.replace('/kitchen/login')
  }

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.()
  }

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#1C1713] text-white/70 font-display">Loading kitchen...</div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#1C1713] text-white">
      <header className="flex flex-wrap items-center gap-3 px-5 py-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-white.png" alt="CIGEN" className="h-8 w-auto" />
        <h1 className="font-display text-2xl font-semibold">Kitchen</h1>
        <span className="relative ml-1 flex h-2.5 w-2.5" title="Live">
          <span className="ping-dot absolute inline-flex h-full w-full rounded-full bg-[#3E8E5A]" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#3E8E5A]" />
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-sm">
          {me?.name && <span className="text-white/60">{me.name}</span>}
          <button onClick={toggleSound} className={`rounded-full px-4 py-2 ${sound ? 'bg-[#F4A62A] text-[#1C1713]' : 'bg-white/10'}`}>
            {sound ? 'Sound on' : 'Sound off'}
          </button>
          <button onClick={fullscreen} className="rounded-full bg-white/10 px-4 py-2">Full screen</button>
          {me?.manager && (
            <button onClick={() => router.push('/orders')} className="rounded-full bg-white/10 px-4 py-2">Dashboard</button>
          )}
          <button onClick={signOut} className="rounded-full bg-white/10 px-4 py-2">Sign out</button>
        </div>
      </header>

      {error && <p className="mx-5 mb-2 rounded-xl bg-red-500/15 px-4 py-2 text-red-200">{error}</p>}

      <div className="grid flex-1 grid-cols-1 gap-4 px-5 pb-5 lg:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => o.status === col.status)
          return (
            <section key={col.status} className="flex min-h-[40vh] flex-col rounded-[28px] bg-white/[0.05] p-3">
              <div className="mb-3 flex items-center justify-between rounded-full px-5 py-2.5" style={{ background: col.color, color: col.fg }}>
                <span className="font-display text-xl font-semibold">{col.title}</span>
                <span className="font-mono text-xl">{list.length}</span>
              </div>
              <div className="space-y-3 overflow-y-auto">
                {list.length === 0 && <p className="py-10 text-center text-white/35">Nothing here</p>}
                {list.map((o) => {
                  const mins = minutesAgo(o.created_at, now)
                  const late = col.status !== 'ready' && mins >= 15
                  return (
                    <article key={o.id} className="slide-in rounded-3xl bg-[#FBF6E8] p-4 text-[#1C1713]">
                      <div className="flex items-center justify-between">
                        <span className="font-display text-2xl font-semibold">#{o.id.slice(0, 4).toUpperCase()}</span>
                        <span className={`rounded-full px-3 py-1 text-sm font-medium ${late ? 'bg-red-600 text-white' : 'bg-[#1C1713]/10'}`}>
                          {mins < 1 ? 'Just now' : `${mins} min`}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-[#1C1713]/60">
                        {TYPE_LABEL[o.type] ?? o.type} · {o.channel}
                      </p>
                      <ul className="mt-3 space-y-1 text-xl">
                        {(Array.isArray(o.items) ? o.items : []).map((it, i) => (
                          <li key={i}>
                            <span className="font-mono font-semibold">{it.qty} ×</span> {it.name}
                          </li>
                        ))}
                      </ul>
                      <button
                        onClick={() => advance(o.id, col.next)}
                        className="mt-4 w-full rounded-full py-3.5 text-lg font-medium text-white transition active:scale-[0.98]"
                        style={{ background: col.status === 'preparing' ? '#3E8E5A' : col.status === 'new' ? '#E0612F' : '#1C1713' }}
                      >
                        {col.button}
                      </button>
                    </article>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
