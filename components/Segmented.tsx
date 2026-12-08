'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

// Browsers warn about useLayoutEffect on the server, so fall back to useEffect there
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

type Option = { key: string; label: string; count?: number }

// Pill-shaped toggle group. The dark pill slides smoothly to whichever button is picked.
export default function Segmented({
  options,
  value,
  onChange,
}: {
  options: Option[]
  value: string
  onChange: (key: string) => void
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [box, setBox] = useState<{ left: number; width: number } | null>(null)
  const [animate, setAnimate] = useState(false)

  const measure = useCallback(() => {
    const el = btnRefs.current[value]
    if (el) setBox({ left: el.offsetLeft, width: el.offsetWidth })
  }, [value])

  // Place the pill under the active button (without animating the very first time)
  useIsoLayoutEffect(() => {
    measure()
  }, [measure, options])

  // Start animating only after the first placement has been painted
  useEffect(() => {
    const id = requestAnimationFrame(() => setAnimate(true))
    return () => cancelAnimationFrame(id)
  }, [])

  // Re-measure when the buttons change size (counts change, fonts load, window resizes)
  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(wrap)
    Object.values(btnRefs.current).forEach((b) => b && ro.observe(b))
    return () => ro.disconnect()
  }, [measure, options])

  return (
    <div
      ref={wrapRef}
      role="group"
      className="relative flex gap-1 rounded-full border border-white/70 bg-white/35 p-1 backdrop-blur-md"
    >
      {box && (
        <span
          aria-hidden="true"
          className="absolute bottom-1 top-1 rounded-full bg-[#1C1713] shadow-sm"
          style={{
            left: box.left,
            width: box.width,
            transition: animate
              ? 'left 0.55s cubic-bezier(0.45, 0, 0.2, 1), width 0.55s cubic-bezier(0.45, 0, 0.2, 1)'
              : 'none',
          }}
        />
      )}
      {options.map((o) => {
        const active = o.key === value
        return (
          <button
            key={o.key}
            ref={(el) => {
              btnRefs.current[o.key] = el
            }}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.key)}
            className={`relative z-10 rounded-full px-5 py-2.5 text-sm transition-colors duration-300 ${
              active ? 'font-medium text-white' : 'text-[#1C1713]/75 hover:text-[#1C1713]'
            }`}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={`ml-2 font-mono text-xs transition-colors duration-300 ${active ? 'text-marigold' : 'text-navy/40'}`}>
                {o.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
