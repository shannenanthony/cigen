'use client'

import { useEffect, useRef, useState } from 'react'
import Shell from '@/components/Shell'
import { supabase } from '@/lib/supabase'

type Line = { role: 'user' | 'agent'; text: string }
type Event = { name: string; ok: boolean; result: string; args?: string }
type Status = 'idle' | 'connecting' | 'live'

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/^http/, 'ws')

// Runs inside the browser's audio thread and hands us the microphone in small pieces
const WORKLET = `
class PcmCapture extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (ch) this.port.postMessage(ch.slice(0))
    return true
  }
}
registerProcessor('pcm-capture', PcmCapture)
`

function toBase64(i16: Int16Array) {
  const bytes = new Uint8Array(i16.buffer, i16.byteOffset, i16.byteLength)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export default function CallPage() {
  const [restaurantId, setRestaurantId] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [events, setEvents] = useState<Event[]>([])
  const [muted, setMuted] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [headphones, setHeadphones] = useState(false)
  const headphonesRef = useRef(false)

  const ws = useRef<WebSocket | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const micCtx = useRef<AudioContext | null>(null)
  const outCtx = useRef<AudioContext | null>(null)
  const analyser = useRef<AnalyserNode | null>(null)
  const sources = useRef<Set<AudioBufferSourceNode>>(new Set())
  const nextTime = useRef(0)
  const micLevel = useRef(0)
  const mutedRef = useRef(false)
  const turnBreak = useRef(true)
  const pending = useRef<number[]>([])
  const raf = useRef(0)
  const orb = useRef<HTMLDivElement | null>(null)
  const ring = useRef<HTMLDivElement | null>(null)
  const logEnd = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    supabase
      .from('restaurant_members')
      .select('restaurant_id')
      .limit(1)
      .maybeSingle()
      .then(({ data }) => data && setRestaurantId(data.restaurant_id as string))
  }, [])

  useEffect(() => {
    if (status !== 'live') return
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => window.clearInterval(t)
  }, [status])

  useEffect(() => {
    logEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [lines])

  useEffect(() => () => stop(), []) // eslint-disable-line react-hooks/exhaustive-deps

  function stop() {
    window.cancelAnimationFrame(raf.current)
    try {
      if (ws.current && ws.current.readyState <= 1) {
        ws.current.send(JSON.stringify({ type: 'end' }))
        ws.current.close()
      }
    } catch {}
    ws.current = null
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    sources.current.forEach((s) => {
      try {
        s.stop()
      } catch {}
    })
    sources.current.clear()
    micCtx.current?.close().catch(() => {})
    outCtx.current?.close().catch(() => {})
    micCtx.current = null
    outCtx.current = null
    analyser.current = null
    nextTime.current = 0
    pending.current = []
    if (orb.current) orb.current.style.transform = 'scale(1)'
    if (ring.current) ring.current.style.opacity = '0'
    setStatus('idle')
    setMuted(false)
    mutedRef.current = false
  }

  function play(b64: string) {
    const ctx = outCtx.current
    if (!ctx || !analyser.current) return
    const bin = atob(b64)
    const n = Math.floor(bin.length / 2)
    const f = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      let v = (bin.charCodeAt(2 * i + 1) << 8) | bin.charCodeAt(2 * i)
      if (v >= 0x8000) v -= 0x10000
      f[i] = v / 32768
    }
    const buf = ctx.createBuffer(1, n, 24000)
    buf.copyToChannel(f, 0)
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.connect(analyser.current)
    const at = Math.max(ctx.currentTime + 0.03, nextTime.current)
    src.start(at)
    nextTime.current = at + buf.duration
    sources.current.add(src)
    src.onended = () => sources.current.delete(src)
  }

  function interrupt() {
    sources.current.forEach((s) => {
      try {
        s.stop()
      } catch {}
    })
    sources.current.clear()
    nextTime.current = 0
  }

  function addText(role: 'user' | 'agent', text: string) {
    setLines((prev) => {
      const last = prev[prev.length - 1]
      if (last && last.role === role && !turnBreak.current) {
        return [...prev.slice(0, -1), { role, text: last.text + text }]
      }
      return [...prev, { role, text }]
    })
    turnBreak.current = false
  }

  async function start() {
    setError('')
    setLines([])
    setEvents([])
    setSeconds(0)
    if (!restaurantId) return setError('Could not find your restaurant yet. Wait a moment and try again.')
    if (!navigator.mediaDevices?.getUserMedia) return setError('This browser cannot use the microphone. Use Chrome or Edge on http://localhost:3000.')
    setStatus('connecting')
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      })
      stream.current = media

      const mic = new AudioContext({ sampleRate: 16000 })
      const out = new AudioContext({ sampleRate: 24000 })
      micCtx.current = mic
      outCtx.current = out
      await out.resume()
      await mic.resume()

      const an = out.createAnalyser()
      an.fftSize = 512
      an.connect(out.destination)
      analyser.current = an

      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
      await mic.audioWorklet.addModule(url)
      URL.revokeObjectURL(url)
      const node = new AudioWorkletNode(mic, 'pcm-capture')
      const mute = mic.createGain()
      mute.gain.value = 0
      mic.createMediaStreamSource(media).connect(node)
      node.connect(mute).connect(mic.destination)

      const socket = new WebSocket(`${API}/voice`)
      ws.current = socket
      socket.onopen = () => socket.send(JSON.stringify({ type: 'start', restaurant_id: restaurantId }))

      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        const f = e.data
        let sum = 0
        for (let i = 0; i < f.length; i++) sum += f[i] * f[i]
        micLevel.current = mutedRef.current ? 0 : Math.sqrt(sum / f.length)
        if (socket.readyState !== 1 || mutedRef.current) return
        // On speakers, stop listening while the agent talks (and for a moment after) so it never hears itself.
        const agentTalking = !!outCtx.current && nextTime.current + 0.4 > outCtx.current.currentTime
        if (agentTalking && !headphonesRef.current) return
        for (let i = 0; i < f.length; i++) pending.current.push(f[i])
        if (pending.current.length >= 2048) {
          const chunk = pending.current.splice(0, pending.current.length)
          const i16 = new Int16Array(chunk.length)
          for (let i = 0; i < chunk.length; i++) i16[i] = Math.max(-1, Math.min(1, chunk[i])) * 0x7fff
          socket.send(JSON.stringify({ type: 'audio', data: toBase64(i16) }))
        }
      }

      socket.onmessage = (e) => {
        let m: any
        try {
          m = JSON.parse(e.data)
        } catch {
          return
        }
        if (m.type === 'ready') setStatus('live')
        else if (m.type === 'audio') play(m.data)
        else if (m.type === 'interrupted') interrupt()
        else if (m.type === 'transcript') addText(m.role, m.text)
        else if (m.type === 'turn') turnBreak.current = true
        else if (m.type === 'tool') setEvents((p) => [...p, { name: m.name, ok: m.ok, result: m.result, args: m.args }])
        else if (m.type === 'error') {
          setError(m.message)
          stop()
        } else if (m.type === 'ended') stop()
      }
      socket.onerror = () => {
        setError('Could not reach the api. Is it running on localhost:4000?')
        stop()
      }
      socket.onclose = () => {
        if (ws.current === socket) stop()
      }

      // Moves the orb with whoever is speaking
      const data = new Uint8Array(an.fftSize)
      const loop = () => {
        an.getByteTimeDomainData(data)
        let s = 0
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128
          s += v * v
        }
        const agent = Math.min(1, Math.sqrt(s / data.length) * 5)
        const user = Math.min(1, micLevel.current * 9)
        const lvl = Math.max(agent, user)
        if (orb.current) orb.current.style.transform = `scale(${1 + lvl * 0.28})`
        if (ring.current) {
          ring.current.style.opacity = String(0.25 + lvl * 0.6)
          ring.current.style.transform = `scale(${1.12 + lvl * 0.5})`
          ring.current.style.background = agent >= user ? 'rgba(244,166,42,.55)' : 'rgba(123,211,155,.55)'
        }
        raf.current = window.requestAnimationFrame(loop)
      }
      raf.current = window.requestAnimationFrame(loop)
    } catch (err: any) {
      stop()
      setError(
        err?.name === 'NotAllowedError'
          ? 'The microphone is blocked. Click the lock icon next to the address bar and allow the microphone.'
          : err?.message || 'Could not start the call.'
      )
    }
  }

  function toggleMute() {
    mutedRef.current = !mutedRef.current
    setMuted(mutedRef.current)
  }

  const live = status === 'live'
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')

  return (
    <Shell title="Call agent" subtitle="Talk to your restaurant's AI like a customer would">
      <div className="grid gap-4 lg:grid-cols-5">
        {/* The call */}
        <div className="rise lg:col-span-2 flex flex-col items-center rounded-[28px] bg-[#1C1713] p-8 text-white" style={{ '--d': '40ms' } as React.CSSProperties}>
          <p className="text-sm text-white/60">
            {status === 'idle' && 'Ready'}
            {status === 'connecting' && 'Connecting...'}
            {live && `In call · ${mm}:${ss}`}
          </p>

          <div className="relative my-10 grid h-52 w-52 place-items-center">
            <div ref={ring} className="absolute inset-0 rounded-full opacity-0 blur-xl transition-[background] duration-300" style={{ background: 'rgba(244,166,42,.55)' }} />
            <div
              ref={orb}
              className="relative h-40 w-40 rounded-full transition-transform duration-75"
              style={{
                background: live
                  ? 'radial-gradient(circle at 35% 30%, #FFD08A, #E0612F 60%, #B8461B)'
                  : 'radial-gradient(circle at 35% 30%, #5b4a3c, #2a211a 70%)',
                boxShadow: live ? '0 10px 40px rgba(224,97,47,.45)' : 'none',
              }}
            />
          </div>

          {!live && status !== 'connecting' && (
            <button
              onClick={start}
              className="pill-btn flex h-14 w-full max-w-[280px] items-center justify-between rounded-full bg-white pl-6 pr-2 text-[15px] font-medium text-[#1C1713]"
            >
              <span>Start call</span>
              <span className="grid h-10 w-10 place-items-center rounded-full bg-[#E0612F]">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8.1 9.9a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z" />
                </svg>
              </span>
            </button>
          )}
          {status === 'connecting' && <p className="h-14 text-white/70">Please allow the microphone...</p>}
          {live && (
            <div className="flex w-full max-w-[280px] items-center gap-3">
              <button
                onClick={toggleMute}
                className={`h-14 flex-1 rounded-full text-[15px] font-medium transition-colors ${muted ? 'bg-marigold text-[#1C1108]' : 'bg-white/10 text-white hover:bg-white/20'}`}
              >
                {muted ? 'Unmute' : 'Mute'}
              </button>
              <button onClick={stop} className="h-14 flex-1 rounded-full bg-[#D6452B] text-[15px] font-medium text-white transition-colors hover:bg-[#c03a22]">
                End call
              </button>
            </div>
          )}
          <label className="mt-6 flex cursor-pointer items-center gap-2.5 text-xs text-white/60">
            <input
              type="checkbox"
              checked={headphones}
              onChange={(e) => {
                headphonesRef.current = e.target.checked
                setHeadphones(e.target.checked)
              }}
              className="h-4 w-4 accent-[#E0612F]"
            />
            I'm using headphones (lets you interrupt the agent)
          </label>
          {!headphones && <p className="mt-2 text-center text-[11px] text-white/40">Speakers mode: wait for the agent to finish talking before you speak.</p>}
          {error && <p className="mt-4 text-center text-sm text-[#FF9B84]">{error}</p>}
        </div>

        {/* What was said */}
        <div className="rise lg:col-span-3 flex min-h-[420px] flex-col rounded-[28px] bg-[#FBF6E8] p-6" style={{ '--d': '100ms' } as React.CSSProperties}>
          <h2 className="font-display text-2xl font-semibold">Conversation</h2>
          <p className="mb-4 text-sm text-navy/55">Said aloud on the call, written out live. Saved to your conversations when the call ends.</p>
          <div className="flex-1 space-y-3 overflow-y-auto pr-1" style={{ maxHeight: 420 }}>
            {lines.length === 0 && <p className="py-10 text-center text-navy/45">Start a call and say hello. Try: "Mujhe do paneer tikka chahiye."</p>}
            {lines.map((l, i) => (
              <div key={i} className={`flex ${l.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <p className={`max-w-[85%] rounded-[20px] px-4 py-2.5 text-[15px] leading-snug ${l.role === 'user' ? 'bg-[#1C1713] text-white' : 'bg-[#E4DAC0]'}`}>{l.text}</p>
              </div>
            ))}
            {events.map((ev, i) => (
              <div
                key={`e${i}`}
                className={`rounded-2xl px-4 py-2.5 text-sm ${ev.ok ? 'bg-[#3E8E5A]/15 text-[#245C39]' : 'bg-[#D6452B]/10 text-[#9A2E1A]'}`}
              >
                <span className="font-medium">{ev.name === 'place_order' ? 'Order' : ev.name === 'cancel_reservation' ? 'Cancellation' : 'Table booking'}:</span> {ev.result}
                {!ev.ok && ev.args && <span className="mt-1 block break-all font-mono text-[11px] opacity-70">Sent: {ev.args}</span>}
              </div>
            ))}
            <div ref={logEnd} />
          </div>
        </div>
      </div>
    </Shell>
  )
}
