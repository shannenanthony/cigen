'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import GlowOrbs from '@/components/GlowOrbs'

const BRAND = 'CIGEN'

// Three different bills take turns coming out of the printer
const BILLS = [
  {
    ref: '#7f31c9a2',
    source: 'WhatsApp',
    kind: 'Delivery',
    lines: [
      ['2', 'Butter Chicken', '900'],
      ['3', 'Garlic Naan', '270'],
    ],
    total: '1,170',
    delay: '0s',
  },
  {
    ref: '#a42e08d5',
    source: 'Voice call',
    kind: 'Pickup',
    lines: [
      ['1', 'Paneer Tikka', '320'],
      ['2', 'Veg Biryani', '640'],
    ],
    total: '960',
    delay: '-20.4s',
  },
  {
    ref: '#c91b57e3',
    source: 'WhatsApp',
    kind: 'Dine-in',
    lines: [
      ['3', 'Masala Dosa', '360'],
      ['2', 'Filter Coffee', '140'],
    ],
    total: '500',
    delay: '-10.2s',
  },
]

// Torn-paper edges (30 teeth across 300 units): bottom of each bill, and the top once it is ripped off
const ZIG_BOTTOM =
  '0,0 300,0' + Array.from({ length: 30 }, (_, k) => 30 - k).map((i) => ` ${i * 10 - 5},10 ${(i - 1) * 10},0`).join('')
const ZIG_TOP = '0,10' + Array.from({ length: 30 }, (_, k) => k + 1).map((i) => ` ${i * 10 - 5},0 ${i * 10},10`).join('')

const CSS = `
  /* glass card: smooth zoom + warm glow on hover, both ease back out on leave */
  .glass-card {
    transform: scale(1);
    box-shadow: 0 30px 80px rgba(0,0,0,.35), 0 0 0 rgba(244,166,42,0), 0 0 0 rgba(224,97,47,0), inset 1px 1px 0 rgba(255,255,255,.55);
    transition: transform .9s cubic-bezier(.45,0,.2,1), box-shadow 1.1s cubic-bezier(.45,0,.2,1), border-color 1.1s ease;
    will-change: transform;
  }
  .glass-card:hover {
    transform: scale(1.035);
    border-color: rgba(255,214,150,.6);
    box-shadow: 0 40px 100px rgba(0,0,0,.45), 0 0 70px rgba(244,166,42,.38), 0 0 140px rgba(224,97,47,.26), inset 1px 1px 0 rgba(255,255,255,.65);
  }

  /* sign-in button: very soft light sweep */
  .gl-btn { position: relative; overflow: hidden; transition: transform .3s ease, box-shadow .3s ease, background-color .3s ease; }
  .gl-btn::after {
    content: ""; position: absolute; top: 0; left: -50%; width: 30%; height: 100%;
    background: linear-gradient(100deg, transparent, rgba(255,255,255,.16), transparent);
    transform: skewX(-18deg); transition: left 1s ease;
  }
  .gl-btn:hover:not(:disabled) {
    transform: translateY(-1px);
    background-color: rgba(255,255,255,.2);
    box-shadow: 0 8px 22px rgba(0,0,0,.28), inset 0 1px 0 rgba(255,255,255,.45);
  }
  .gl-btn:hover:not(:disabled)::after { left: 120%; }
  .gl-btn:active:not(:disabled) { transform: translateY(0) scale(.98); }

  /* Each bill prints out, is torn off (quick tug, rip, drops away) and the next bill
     starts feeding from the torn edge at the moment of the rip. 30.6s loop, one bill every 10.2s. */
  .receipt {
    position: absolute; left: 0; right: 0; top: 0; opacity: 0;
    transform-origin: 30% 0;
    animation: receiptTear 30.6s cubic-bezier(.45,0,.2,1) infinite;
  }
  @keyframes receiptTear {
    0%     { transform: translateY(calc(-100% + 26px)) rotate(0); opacity: 1; }
    9.8%   { transform: translateY(0) rotate(0); opacity: 1; }
    31%    { transform: translateY(0) rotate(0); opacity: 1; }
    32%    { transform: translateY(5px) rotate(-1.4deg); opacity: 1; }
    32.7%  { transform: translateY(3px) rotate(-.6deg); opacity: 1; }
    33.33% { transform: translateY(14px) rotate(3.2deg); opacity: 1; animation-timing-function: cubic-bezier(.55,0,1,.6); }
    35.6%  { transform: translateY(230px) translateX(34px) rotate(11deg); opacity: 0; }
    35.65% { transform: translateY(calc(-100% + 26px)) rotate(0); opacity: 0; }
    100%   { transform: translateY(calc(-100% + 26px)) rotate(0); opacity: 0; }
  }

  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    20%, 60% { transform: translateX(-6px); }
    40%, 80% { transform: translateX(6px); }
  }
  .shake { animation: shake 0.4s ease-in-out; }

  @media (prefers-reduced-motion: reduce) {
    .receipt { animation: none; }
    .receipt:first-child { opacity: 1; transform: none; }
    .glass-card { transition: none; }
  }
`

const field =
  'h-[52px] w-full rounded-full border border-white/35 bg-white/12 px-5 text-base text-white placeholder:text-white/60 outline-none transition focus:border-white/80 focus:bg-white/20'
const label = 'text-xs uppercase tracking-[0.12em] text-white/80'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }
    router.replace('/orders')
  }

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-[#24150d] text-white">
      <style>{CSS}</style>

      {/* warm blurred backdrop */}
      <GlowOrbs variant="page" />
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(180deg,rgba(20,10,5,.35),rgba(20,10,5,.55))' }} />

      <header className="relative z-10 flex items-center justify-between px-6 pt-8 md:px-14 md:pt-11">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-white.png" alt={BRAND} className="h-6 w-auto" />
        <span className="hidden text-[13px] uppercase tracking-[0.12em] text-white/75 sm:block">AI voice · WhatsApp · Live orders</span>
      </header>

      <div className="relative z-10 flex flex-1 items-center justify-center gap-16 px-6 py-10">
        {/* LEFT: glass sign-in card */}
        <form
          onSubmit={handleLogin}
          className="glass-card flex w-full max-w-[520px] flex-col gap-7 rounded-[36px] border border-white/35 bg-white/12 px-8 py-10 backdrop-blur-[22px] backdrop-saturate-[1.4] sm:px-12 sm:py-11"
        >
          <div className="flex items-center justify-between">
            <span className="rounded-full border border-white/55 px-3.5 py-[7px] text-xs uppercase tracking-[0.14em]">Owner dashboard</span>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
            </svg>
          </div>

          <h1 className="font-display text-[42px] uppercase leading-[1.02] tracking-[-0.01em] sm:text-[50px]">
            <span className="font-light">Run your</span>
            <br />
            <span className="font-bold">Restaurant</span>
            <br />
            <span className="font-light">the smart</span> <span className="font-bold">way</span>
          </h1>

          <div className="mt-1 flex flex-col gap-3.5">
            <label htmlFor="email" className={label}>
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@restaurant.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={field}
              required
            />

            <label htmlFor="password" className={label}>
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${field} pr-14`}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4A62A]"
              >
                {showPassword ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 3l18 18" />
                    <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                    <path d="M9.9 5.1A9.7 9.7 0 0112 5c5 0 8.5 4 9.5 7a11.6 11.6 0 01-2.7 4.2M6.6 6.6A11.5 11.5 0 002.5 12c1 3 4.5 7 9.5 7 1.5 0 2.9-.4 4.1-1" />
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2.5 12C3.5 9 7 5 12 5s8.5 4 9.5 7c-1 3-4.5 7-9.5 7s-8.5-4-9.5-7z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>

            {error && (
              <p
                key={error}
                role="alert"
                className="shake rounded-2xl border border-[#ff9b8f]/40 bg-[#D94B3D]/25 px-4 py-2.5 text-sm text-[#ffd9d3]"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="gl-btn mt-2.5 flex h-14 items-center justify-between rounded-full border border-white/50 bg-[#140c08]/55 pl-[26px] pr-2 text-base font-medium text-white backdrop-blur-[10px] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F4A62A]/50 disabled:opacity-60"
            >
              <span className="flex items-center gap-2">
                {loading && (
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.3" />
                    <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                )}
                {loading ? 'Signing in...' : 'Sign in'}
              </span>
              <span className="grid h-10 w-10 place-items-center rounded-full bg-[#F4A62A]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1c1108" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 17L17 7M8 7h9v9" />
                </svg>
              </span>
            </button>
          </div>

          <p className="mt-auto text-center text-xs uppercase tracking-[0.1em] text-white/75">Secure sign-in</p>
        </form>

        {/* RIGHT: the bill printer */}
        <div className="hidden w-[340px] shrink-0 lg:block" aria-hidden="true">
          <div className="relative z-[2] h-[30px] rounded-full bg-[#10171f] shadow-[0_10px_24px_rgba(0,0,0,.4),inset_0_1px_0_rgba(255,255,255,.12)]">
            <div className="absolute inset-x-[18px] top-[13px] h-[3px] rounded-sm bg-[#C28A3A]" />
          </div>

          <div className="relative z-[1] -mt-2 mx-5 h-[336px]" style={{ clipPath: 'inset(0 -140px -520px -140px)' }}>
            {BILLS.map((b) => (
              <div key={b.ref} className="receipt font-mono text-[#2a241c]" style={{ animationDelay: b.delay }}>
                <svg className="block h-[10px] w-full" viewBox="0 0 300 10" preserveAspectRatio="none">
                  <polygon points={ZIG_TOP} fill="#F8F5EA" />
                </svg>
                <div className="bg-[#F8F5EA] px-[22px] pb-2 pt-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-base font-medium">{b.ref}</span>
                    <span className="text-[13px] text-[#8a8372]">just now</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <span
                      className={`rounded-md px-2.5 py-[5px] text-xs ${
                        b.source === 'WhatsApp' ? 'bg-[#D8EBD3] text-[#2F6B3A]' : 'bg-[#DCE6F5] text-[#2D4F86]'
                      }`}
                    >
                      {b.source}
                    </span>
                    <span className="rounded-md bg-[#ECE8DD] px-2.5 py-[5px] text-xs text-[#5a5446]">{b.kind}</span>
                  </div>
                  <div className="mt-4 border-t border-dashed border-[#b9b29f]" />
                  {b.lines.map(([qty, name, price]) => (
                    <div key={name} className="mt-3.5 flex justify-between text-sm">
                      <span>
                        <span className="text-[#8a8372]">{qty}×</span>&nbsp;&nbsp;{name}
                      </span>
                      <span>{price}</span>
                    </div>
                  ))}
                  <div className="mt-4 border-t border-dashed border-[#b9b29f]" />
                  <div className="mt-3.5 flex items-baseline justify-between pb-2">
                    <span className="text-[15px]">Total</span>
                    <span className="text-lg font-medium">{b.total}</span>
                  </div>
                </div>
                <svg className="block h-[10px] w-full" viewBox="0 0 300 10" preserveAspectRatio="none">
                  <polygon points={ZIG_BOTTOM} fill="#F8F5EA" />
                </svg>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}
