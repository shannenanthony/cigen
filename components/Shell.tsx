'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useNow } from '@/lib/useNow'
import CountUp from '@/components/CountUp'

const icon = 'w-[18px] h-[18px] shrink-0'

// The orange pill under the active menu item slides between pages. Every page renders its own
// Shell, so the last position is remembered here and the pill glides from there to the new item.
type Box = { left: number; top: number; width: number; height: number }
let lastBox: Box | null = null
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

const NAV = [
  {
    href: '/',
    label: 'Overview',
    icon: (
      <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </svg>
    ),
  },
  {
    href: '/orders',
    label: 'Orders',
    icon: (
      <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
        <path d="M9 8h6M9 12h6" />
      </svg>
    ),
  },
  {
    href: '/reservations',
    label: 'Reservations',
    icon: (
      <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M3 10h18M8 3v4M16 3v4" />
      </svg>
    ),
  },
  {
    href: '/menu',
    label: 'Menu',
    icon: (
      <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 4h16v16H4z" />
        <path d="M8 9h8M8 13h8M8 17h5" />
      </svg>
    ),
  },
  {
    href: '/call',
    label: 'Call agent',
    icon: (
      <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8.1 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z" />
      </svg>
    ),
  },
  {
    href: '/staff',
    label: 'Staff',
    icon: (
      <svg className={icon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0113 0" />
        <path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.2a6.5 6.5 0 013.5 5.8" />
      </svg>
    ),
  },
]

// Wraps every dashboard page: login check + navy sidebar + page title.
export default function Shell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const now = useNow()
  const [ready, setReady] = useState(false)
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({})
  const [box, setBox] = useState<Box | null>(lastBox)
  const [animate, setAnimate] = useState(false)

  const activeHref = NAV.find((n) => (n.href === '/' ? pathname === '/' : pathname.startsWith(n.href)))?.href

  const measure = useCallback((): Box | null => {
    const el = activeHref ? linkRefs.current[activeHref] : null
    return el ? { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight } : null
  }, [activeHref])

  useIsoLayoutEffect(() => {
    if (!ready) return
    const m = measure()
    if (!m) return
    const start = lastBox // where the pill was on the page we came from
    if (!start) {
      // very first page: just place the pill, no animation
      setAnimate(false)
      setBox(m)
      lastBox = m
      return
    }
    // Next keeps earlier pages alive, so this page may remember its own old spot.
    // Always begin from the previous page's spot (no animation), then slide to the new one.
    setAnimate(false)
    setBox(start)
    let r1 = 0
    let r2 = 0
    r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        setAnimate(true)
        setBox(m)
        lastBox = m
      })
    })
    return () => {
      cancelAnimationFrame(r1)
      cancelAnimationFrame(r2)
    }
  }, [ready, activeHref, measure])

  useEffect(() => {
    const onResize = () => {
      const m = measure()
      if (m) {
        setBox(m)
        lastBox = m
      }
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [measure])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) {
        router.replace('/login')
        return
      }
      // Kitchen / waiter accounts only get the kitchen screen. Switched-off accounts are signed out.
      const { data: rows } = await supabase
        .from('restaurant_members')
        .select('role, active')
        .eq('user_id', session.user.id)
        .limit(1)
      const m = rows?.[0]
      if (m && m.active === false) {
        await supabase.auth.signOut()
        router.replace('/login')
        return
      }
      if (m && (m.role === 'kitchen' || m.role === 'waiter')) {
        router.replace('/kitchen')
        return
      }
      setReady(true)
    })
  }, [router])

  async function signOut() {
    await supabase.auth.signOut()
    router.replace('/login')
  }

  if (!ready) {
    return (
      <div className="min-h-screen grid place-items-center bg-paper">
        <div className="flex items-center gap-3 text-navy/60 font-display">
          <span className="relative flex h-3 w-3">
            <span className="ping-dot absolute inline-flex h-full w-full rounded-full bg-marigold" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-marigold" />
          </span>
          Loading...
        </div>
      </div>
    )
  }

  const dateText = now
    ? now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
    : ''

  return (
    <div className="min-h-screen bg-paper text-navy md:flex md:gap-6 md:p-6">
      <aside className="bg-[#1C1713] text-white md:w-56 md:shrink-0 md:sticky md:top-6 md:h-[calc(100vh-3rem)] md:rounded-[2rem] flex md:flex-col items-center md:items-stretch gap-1 p-3 md:p-5 overflow-x-auto">
        <div className="flex items-center md:mb-8 md:px-3 md:py-1 shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-white.png" alt="CIGEN" className="w-32 md:w-40 h-auto max-w-full" />
        </div>

        <nav className="relative flex md:flex-col gap-1 flex-1">
          {box && (
            <span
              aria-hidden="true"
              className="absolute rounded-full bg-[#E0612F]"
              style={{
                left: box.left,
                top: box.top,
                width: box.width,
                height: box.height,
                transition: animate
                  ? 'left 0.5s cubic-bezier(0.45, 0, 0.2, 1), top 0.5s cubic-bezier(0.45, 0, 0.2, 1), width 0.5s cubic-bezier(0.45, 0, 0.2, 1), height 0.5s cubic-bezier(0.45, 0, 0.2, 1)'
                  : 'none',
              }}
            />
          )}
          {NAV.map((n) => {
            const active = n.href === activeHref
            return (
              <Link
                key={n.href}
                href={n.href}
                ref={(el) => {
                  linkRefs.current[n.href] = el
                }}
                className={`relative z-10 flex items-center gap-3 px-3 py-2.5 rounded-full text-[15px] whitespace-nowrap transition-colors duration-300 ${
                  active ? 'text-white font-medium' : 'text-white/65 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span>{n.icon}</span>
                {n.label}
              </Link>
            )
          })}
        </nav>

        <button
          onClick={signOut}
          className="text-sm text-white/50 hover:text-white px-3 py-2 whitespace-nowrap text-left transition-colors"
        >
          Sign out
        </button>
      </aside>

      <main className="flex-1 min-w-0 p-5 md:px-4 md:py-6 max-w-6xl">
        <header className="rise mb-8">
          <p className="text-sm text-navy/50 h-5">{subtitle ?? dateText}</p>
          <h1 className="font-display font-semibold text-4xl md:text-[54px] leading-none tracking-tight">{title}</h1>
        </header>
        {children}
      </main>
    </div>
  )
}

const TONES = {
  orange: { box: 'bg-[#E0612F] text-white', label: 'text-white/85', sub: 'text-white/80', num: 'text-white' },
  dark: { box: 'bg-[#1C1713] text-white', label: 'text-white/65', sub: 'text-white/60', num: 'text-marigold' },
  beige: { box: 'bg-[#E4DAC0] text-[#1C1713]', label: 'text-[#1C1713]/60', sub: 'text-[#1C1713]/55', num: '' },
  cream: { box: 'bg-[#FBF6E8] text-[#1C1713]', label: 'text-[#1C1713]/60', sub: 'text-[#1C1713]/55', num: '' },
}

export function StatCard({
  label,
  value,
  format,
  sub,
  tone = 'cream',
  mono = false,
  delay = 0,
}: {
  label: string
  value: number
  format?: (n: number) => string
  sub?: string
  tone?: keyof typeof TONES
  mono?: boolean
  delay?: number
}) {
  const t = TONES[tone]
  return (
    <div
      style={{ '--d': `${delay}ms` } as React.CSSProperties}
      className={`rise lift relative flex min-h-[150px] flex-col justify-between overflow-hidden rounded-[28px] border border-transparent p-6 ${t.box}`}
    >
      {tone === 'dark' && <div className="glow absolute -right-8 -top-8 h-32 w-32 rounded-full bg-marigold/30 blur-2xl" />}
      <p className={`relative text-sm ${t.label}`}>{label}</p>
      <div className="relative">
        <p className={`${mono ? 'font-mono' : 'font-display'} text-[40px] font-semibold leading-none ${t.num}`}>
          <CountUp value={value} format={format} />
        </p>
        {sub && <p className={`mt-2 text-sm ${t.sub}`}>{sub}</p>}
      </div>
    </div>
  )
}

export function SkeletonRows({ count = 4, height = 'h-20' }: { count?: number; height?: string }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={`skeleton ${height}`} />
      ))}
    </div>
  )
}
