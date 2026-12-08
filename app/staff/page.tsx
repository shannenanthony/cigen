'use client'

import { useCallback, useEffect, useState } from 'react'
import Shell, { SkeletonRows } from '@/components/Shell'
import { supabase } from '@/lib/supabase'

type Member = {
  user_id: string
  role: string
  full_name: string | null
  phone: string | null
  username: string | null
  email: string | null
  active: boolean | null
  created_at: string | null
}

const API = process.env.NEXT_PUBLIC_API_URL
const ROLE_LABEL: Record<string, string> = { owner: 'Owner', manager: 'Manager', kitchen: 'Kitchen', waiter: 'Waiter' }
const ROLE_BG: Record<string, string> = { owner: '#1C1713', manager: '#E0612F', kitchen: '#F4A62A', waiter: '#3E8E5A' }
const ROLE_FG: Record<string, string> = { owner: '#fff', manager: '#fff', kitchen: '#1C1713', waiter: '#fff' }

async function callApi(method: string, path: string, body?: unknown): Promise<{ ok: boolean; error?: string }> {
  if (!API) return { ok: false, error: 'NEXT_PUBLIC_API_URL is missing in dashboard/.env.local' }
  const { data } = await supabase.auth.getSession()
  try {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
      body: body ? JSON.stringify(body) : undefined,
    })
    const json = await res.json().catch(() => ({}))
    return res.ok ? { ok: true } : { ok: false, error: json.error ?? 'Something went wrong' }
  } catch {
    return { ok: false, error: "Can't reach the API. Is the api terminal running?" }
  }
}

const inputCls = 'w-full rounded-2xl border border-[#1C1713]/15 bg-white px-4 py-3 outline-none focus:border-[#E0612F]'

export default function StaffPage() {
  const [me, setMe] = useState<string>('')
  const [members, setMembers] = useState<Member[] | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const [role, setRole] = useState('kitchen')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [secret, setSecret] = useState('')
  const [pinFor, setPinFor] = useState<string | null>(null)
  const [newSecret, setNewSecret] = useState('')

  const load = useCallback(async () => {
    const { data: s } = await supabase.auth.getSession()
    const uid = s.session?.user.id
    if (!uid) return
    setMe(uid)
    const { data: mine } = await supabase.from('restaurant_members').select('restaurant_id').eq('user_id', uid).limit(1)
    const rid = mine?.[0]?.restaurant_id
    if (!rid) {
      setMembers([])
      return
    }
    const { data } = await supabase
      .from('restaurant_members')
      .select('user_id, role, full_name, phone, username, email, active, created_at')
      .eq('restaurant_id', rid)
      .order('created_at', { ascending: true })
    setMembers((data ?? []) as Member[])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const limited = role === 'kitchen' || role === 'waiter'

  async function add(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    const body = limited
      ? { role, full_name: name, phone, username, secret }
      : { role, full_name: name, phone, email, secret }
    const r = await callApi('POST', '/staff', body)
    setBusy(false)
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? 'Could not add' })
    setMsg({ ok: true, text: `${name} added.${limited ? ' They can now sign in at the kitchen login page.' : ''}` })
    setName('')
    setPhone('')
    setUsername('')
    setEmail('')
    setSecret('')
    load()
  }

  async function toggle(m: Member) {
    const r = await callApi('PATCH', `/staff/${m.user_id}`, { active: m.active === false })
    if (!r.ok) setMsg({ ok: false, text: r.error ?? 'Could not update' })
    load()
  }

  async function savePin(m: Member) {
    const r = await callApi('PATCH', `/staff/${m.user_id}`, { secret: newSecret })
    if (!r.ok) return setMsg({ ok: false, text: r.error ?? 'Could not change' })
    setMsg({ ok: true, text: `New ${m.role === 'manager' ? 'password' : 'PIN'} saved for ${m.full_name ?? 'staff member'}.` })
    setPinFor(null)
    setNewSecret('')
  }

  async function remove(m: Member) {
    if (!window.confirm(`Remove ${m.full_name ?? 'this person'} for good? They will no longer be able to sign in.`)) return
    const r = await callApi('DELETE', `/staff/${m.user_id}`)
    if (!r.ok) setMsg({ ok: false, text: r.error ?? 'Could not remove' })
    load()
  }

  const kitchenUrl = typeof window !== 'undefined' ? `${window.location.origin}/kitchen/login` : '/kitchen/login'

  return (
    <Shell title="Staff" subtitle="Your team and who can sign in">
      <div className="rise mb-6 rounded-[28px] bg-[#1C1713] p-6 text-white">
        <p className="text-sm text-white/60">Kitchen and waiter staff sign in here, on the kitchen tablet or any phone:</p>
        <p className="mt-1 break-all font-mono text-lg text-[#F4A62A]">{kitchenUrl}</p>
      </div>

      {msg && (
        <p className={`mb-4 rounded-2xl px-4 py-3 ${msg.ok ? 'bg-[#3E8E5A]/15 text-[#2a6a41]' : 'bg-red-500/10 text-red-700'}`}>{msg.text}</p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <section>
          {members === null ? (
            <SkeletonRows count={3} />
          ) : members.length === 0 ? (
            <p className="rounded-[28px] bg-[#FBF6E8] p-6 text-[#1C1713]/60">No team members found.</p>
          ) : (
            <div className="space-y-3">
              {members.map((m, i) => {
                const mine = m.user_id === me
                const locked = mine || m.role === 'owner'
                const off = m.active === false
                return (
                  <div
                    key={m.user_id}
                    style={{ '--d': `${i * 50}ms` } as React.CSSProperties}
                    className={`rise rounded-[28px] bg-[#FBF6E8] p-5 ${off ? 'opacity-60' : ''}`}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-display text-xl font-semibold">{m.full_name ?? (m.role === 'owner' ? 'Owner' : 'Team member')}{mine ? ' (you)' : ''}</span>
                      <span className="rounded-full px-3 py-1 text-xs font-medium" style={{ background: ROLE_BG[m.role] ?? '#1C1713', color: ROLE_FG[m.role] ?? '#fff' }}>
                        {ROLE_LABEL[m.role] ?? m.role}
                      </span>
                      {off && <span className="rounded-full bg-red-100 px-3 py-1 text-xs text-red-700">Switched off</span>}
                    </div>
                    <p className="mt-1 text-sm text-[#1C1713]/60">
                      {m.username ? `Username: ${m.username}` : m.email ?? ''}
                      {m.phone ? ` · ${m.phone}` : ''}
                      {m.created_at ? ` · Joined ${new Date(m.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                    </p>

                    {!locked && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                        <button onClick={() => toggle(m)} className="rounded-full bg-[#1C1713] px-4 py-2 text-white">
                          {off ? 'Switch on' : 'Switch off'}
                        </button>
                        <button onClick={() => { setPinFor(pinFor === m.user_id ? null : m.user_id); setNewSecret('') }} className="rounded-full bg-[#1C1713]/10 px-4 py-2">
                          {m.role === 'manager' ? 'New password' : 'New PIN'}
                        </button>
                        <button onClick={() => remove(m)} className="rounded-full bg-red-100 px-4 py-2 text-red-700">Remove</button>
                      </div>
                    )}

                    {pinFor === m.user_id && (
                      <div className="mt-3 flex gap-2">
                        <input
                          value={newSecret}
                          onChange={(e) => setNewSecret(m.role === 'manager' ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder={m.role === 'manager' ? 'New password (8+ characters)' : 'New 6-digit PIN'}
                          inputMode={m.role === 'manager' ? 'text' : 'numeric'}
                          className={inputCls}
                        />
                        <button onClick={() => savePin(m)} className="rounded-full bg-[#E0612F] px-5 text-white">Save</button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <form onSubmit={add} className="rise h-fit space-y-3 rounded-[28px] bg-[#E4DAC0] p-6" style={{ '--d': '120ms' } as React.CSSProperties}>
          <h2 className="font-display text-2xl font-semibold">Add a team member</h2>
          <select value={role} onChange={(e) => { setRole(e.target.value); setSecret('') }} className={inputCls}>
            <option value="kitchen">Kitchen (kitchen screen only)</option>
            <option value="waiter">Waiter (kitchen screen only)</option>
            <option value="manager">Manager (full dashboard)</option>
          </select>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" required className={inputCls} />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number (optional)" className={inputCls} />
          {limited ? (
            <>
              <input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))} placeholder="Username, e.g. chef.ravi" required className={inputCls} />
              <input value={secret} onChange={(e) => setSecret(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit PIN" inputMode="numeric" required className={inputCls} />
            </>
          ) : (
            <>
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="Email" required className={inputCls} />
              <input value={secret} onChange={(e) => setSecret(e.target.value)} type="text" placeholder="Password (8+ characters)" required className={inputCls} />
            </>
          )}
          <button disabled={busy} className="w-full rounded-full bg-[#E0612F] py-3.5 text-lg font-medium text-white disabled:opacity-50">
            {busy ? 'Adding...' : 'Add to team'}
          </button>
        </form>
      </div>
    </Shell>
  )
}
