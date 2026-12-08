'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

// Separate sign-in for kitchen and floor staff: username + 6-digit PIN.
export default function KitchenLogin() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const email = `${username.trim().toLowerCase()}@staff.cigen.app`
    const { data, error: err } = await supabase.auth.signInWithPassword({ email, password: pin })
    if (err || !data.user) {
      setBusy(false)
      setError('Wrong username or PIN. Ask your manager if you forgot it.')
      return
    }
    const { data: rows } = await supabase
      .from('restaurant_members')
      .select('role, active')
      .eq('user_id', data.user.id)
      .limit(1)
    const m = rows?.[0]
    if (!m || m.active === false) {
      await supabase.auth.signOut()
      setBusy(false)
      setError('This account is switched off. Please speak to your manager.')
      return
    }
    router.replace('/kitchen')
  }

  return (
    <main className="min-h-screen grid place-items-center bg-[#1C1713] p-5 text-white">
      <div className="rise w-full max-w-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-white.png" alt="CIGEN" className="mx-auto mb-8 w-40 h-auto" />
        <form onSubmit={submit} className="rounded-[28px] bg-white/[0.06] p-7 ring-1 ring-white/10">
          <h1 className="font-display text-3xl font-semibold">Kitchen sign in</h1>
          <p className="mt-1 text-sm text-white/60">Use the username and 6-digit PIN your manager gave you.</p>

          <label className="mt-6 block text-sm text-white/70">Username</label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            required
            className="mt-1.5 w-full rounded-2xl bg-white/10 px-4 py-3.5 text-lg outline-none ring-1 ring-white/10 focus:ring-[#F4A62A]"
          />

          <label className="mt-4 block text-sm text-white/70">PIN</label>
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            required
            minLength={6}
            maxLength={6}
            className="mt-1.5 w-full rounded-2xl bg-white/10 px-4 py-3.5 text-lg tracking-[0.5em] outline-none ring-1 ring-white/10 focus:ring-[#F4A62A]"
          />

          {error && <p className="mt-4 rounded-xl bg-red-500/15 px-3 py-2 text-sm text-red-200">{error}</p>}

          <button
            disabled={busy || pin.length !== 6 || !username.trim()}
            className="mt-6 w-full rounded-full bg-[#E0612F] py-3.5 text-lg font-medium transition hover:brightness-110 disabled:opacity-50"
          >
            {busy ? 'Signing in...' : 'Open kitchen screen'}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-white/40">Owner or manager? Use the main login instead.</p>
      </div>
    </main>
  )
}
