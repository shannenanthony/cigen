'use client'

import CountUp from '@/components/CountUp'
import GlowOrbs from '@/components/GlowOrbs'
import { money } from '@/lib/format'

export type ChartBar = { label: string; value: number; top?: string; highlight?: boolean }

const PLOT_H = 200

// A tidy chart step (1, 2, 2.5, 5, 10 x a power of ten) so the axis labels look round
function niceStep(raw: number) {
  if (raw <= 0) return 250
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const n = raw / mag
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag
}

function compactMoney(v: number) {
  return v >= 1000 ? `₹${+(v / 1000).toFixed(1)}k` : `₹${v}`
}

// Sales bar chart: frosted glass over a warm backdrop (same look as the Orders page chart)
export default function GlassChart({
  eyebrow,
  total,
  caption,
  pill,
  hint,
  bars,
  delay = 0,
}: {
  eyebrow: string
  total: number
  caption: string
  pill?: string
  hint?: string
  bars: ChartBar[]
  delay?: number
}) {
  const max = Math.max(0, ...bars.map((b) => b.value))
  const step = niceStep(max / 4)
  const axisMax = step * 4

  return (
    <section
      className="rise relative overflow-hidden rounded-[28px] bg-[#24150d] p-6 text-white"
      style={{ '--d': `${delay}ms` } as React.CSSProperties}
    >
      <GlowOrbs />
      <div className="absolute inset-0 bg-[#140a05]/40" />

      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.14em] text-white/75">{eyebrow}</p>
          <p className="mt-1.5 font-mono text-[40px] font-semibold leading-none text-marigold">
            <CountUp key={total} value={total} format={(n) => money(n)} duration={700} />
          </p>
          <p className="mt-1.5 text-sm text-white/80">{caption}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {pill && (
            <span className="rounded-full border border-white/55 px-3.5 py-1.5 text-xs uppercase tracking-[0.1em]">{pill}</span>
          )}
          {hint && <span className="text-xs text-white/70">{hint}</span>}
        </div>
      </div>

      <div
        className="relative mt-5 flex flex-col gap-2 rounded-[22px] border border-white/35 bg-white/12 px-5 pb-4 pt-5 backdrop-blur-[18px]"
        style={{ boxShadow: 'inset 1px 1px 0 rgba(255,255,255,.45)' }}
      >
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
              {bars.map((b, i) => (
                <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1" style={{ height: PLOT_H }}>
                  <span className="font-mono text-xs">{b.top ?? ''}</span>
                  <div
                    className="bar grow-y w-full max-w-[64px] rounded-t-[10px] rounded-b-[4px]"
                    title={`${b.label}: ${money(b.value)}`}
                    style={{
                      height: b.value > 0 ? Math.max(4, Math.round((b.value / axisMax) * PLOT_H)) : 0,
                      background: b.highlight ? '#F4A62A' : 'rgba(255,255,255,.55)',
                      '--d': `${i * 60}ms`,
                    } as React.CSSProperties}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-2.5 pl-[54px]">
          {bars.map((b, i) => (
            <span key={i} className={`flex-1 text-center text-xs ${b.highlight ? 'font-medium text-white' : 'text-white/80'}`}>
              {b.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
