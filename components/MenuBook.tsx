'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { money } from '@/lib/format'

type Item = {
  id: string
  name: string
  price: number
  description: string | null
  category: string | null
  available: boolean
}

type Page = { category: string; items: Item[]; part: number; parts: number }

const W = 310 // width of one page
const H = 440 // height of the book
const PER_PAGE = 5 // dishes per page
const EASE = 'cubic-bezier(0.65, 0, 0.25, 1)'
const GOLD = '#C28A3A'

const rightPaper = 'linear-gradient(90deg, #EDE4CB 0%, #FBF6E8 9%, #FBF6E8 100%)'
const leftPaper = 'linear-gradient(270deg, #EDE4CB 0%, #FBF6E8 9%, #FBF6E8 100%)'

// A little book on the page: tap the cover and it swings open to show the live menu.
export default function MenuBook({ items, onToggle }: { items: Item[]; onToggle?: (item: Item) => void }) {
  const [open, setOpen] = useState(false)
  const [peek, setPeek] = useState(false)
  const [index, setIndex] = useState(0)
  const [flip, setFlip] = useState<{ from: number; to: number; phase: 0 | 1 } | null>(null)
  const timers = useRef<number[]>([])

  useEffect(() => {
    const list = timers.current
    return () => list.forEach((t) => window.clearTimeout(t))
  }, [])

  // One page per 5 dishes, grouped by category
  const pages = useMemo<Page[]>(() => {
    const order: string[] = []
    const map: Record<string, Item[]> = {}
    items.forEach((i) => {
      const c = i.category || 'Other'
      if (!map[c]) {
        map[c] = []
        order.push(c)
      }
      map[c].push(i)
    })
    const out: Page[] = []
    order.forEach((c) => {
      const list = map[c]
      const parts = Math.max(1, Math.ceil(list.length / PER_PAGE))
      for (let p = 0; p < parts; p++) {
        out.push({ category: c, items: list.slice(p * PER_PAGE, (p + 1) * PER_PAGE), part: p + 1, parts })
      }
    })
    return out
  }, [items])

  const cats = useMemo(
    () =>
      pages
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => p.part === 1)
        .map(({ p, i }) => ({
          name: p.category,
          first: i,
          count: pages.filter((x) => x.category === p.category).reduce((s, x) => s + x.items.length, 0),
        })),
    [pages]
  )

  const cur = Math.min(index, Math.max(0, pages.length - 1))

  function goTo(target: number) {
    if (flip || target === cur || target < 0 || target >= pages.length) return
    setFlip({ from: cur, to: target, phase: 0 })
    // let the starting position paint, then swing the leaf
    timers.current.push(
      window.setTimeout(() => {
        window.requestAnimationFrame(() => setFlip((f) => (f ? { ...f, phase: 1 } : f)))
      }, 30)
    )
    timers.current.push(
      window.setTimeout(() => {
        setIndex(target)
        setFlip(null)
      }, 1060)
    )
  }

  function openBook() {
    setPeek(false)
    setOpen(true)
  }

  function closeBook() {
    if (flip) return
    setOpen(false)
    timers.current.push(window.setTimeout(() => setIndex(0), 1000))
  }

  // Which page shows on the left and right right now (the turning leaf covers the rest)
  const next = flip ? flip.to > flip.from : true
  const leftIdx = flip ? (next ? flip.from : flip.to) : cur
  const rightIdx = flip ? (next ? flip.to : flip.from) : cur
  const leafFront = flip ? (next ? flip.from : flip.to) : cur
  const leafBack = flip ? (next ? flip.to : flip.from) : cur
  const leafAngle = flip ? (next ? (flip.phase ? -180 : 0) : flip.phase ? 0 : -180) : 0

  const coverAngle = open ? -180 : peek ? -16 : 0

  const face: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
  }

  // ----- the two kinds of page -----
  const left = (i: number) => {
    const active = pages[i]?.category
    const out = items.filter((x) => !x.available)
    return (
      <div className="flex h-full flex-col px-6 py-6">
        <p className="text-[11px] uppercase tracking-[0.22em]" style={{ color: GOLD }}>
          Our menu
        </p>
        <h3 className="mt-0.5 font-display text-[24px] font-semibold leading-tight text-[#1C1713]">Contents</h3>
        <div className="mt-2 min-h-0 flex-[0.9] overflow-y-auto pr-1">
          {cats.length === 0 && <p className="text-sm text-[#1C1713]/55">Nothing here yet.</p>}
          {cats.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => goTo(c.first)}
              className={`flex w-full items-baseline gap-2 border-b border-dashed border-[#1C1713]/20 py-1.5 text-left transition-colors hover:text-[#E0612F] ${
                c.name === active ? 'font-medium text-[#E0612F]' : 'text-[#1C1713]/80'
              }`}
            >
              <span className="text-[14px]">{c.name}</span>
              <span className="flex-1" />
              <span className="font-mono text-xs opacity-60">{c.count}</span>
            </button>
          ))}
        </div>

        <div className="mt-3 flex min-h-0 flex-1 flex-col rounded-2xl bg-[#1C1713]/[0.06] p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#E0612F]">Out of stock</p>
            <span className="rounded-full bg-[#1C1713] px-2 py-0.5 font-mono text-[11px] text-white">{out.length}</span>
          </div>
          <div className="mt-1.5 min-h-0 flex-1 overflow-y-auto pr-1">
            {out.length === 0 && <p className="py-2 text-[12.5px] text-[#1C1713]/55">Everything is in stock.</p>}
            {out.map((it) => (
              <div key={it.id} className="flex items-center gap-2 border-b border-dashed border-[#1C1713]/15 py-1.5 last:border-0">
                <span className="min-w-0 flex-1 truncate text-[13px] text-[#1C1713]/80">{it.name}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={false}
                  aria-label={`Mark ${it.name} back in stock`}
                  title="Back in stock"
                  onClick={() => onToggle?.(it)}
                  className="relative h-6 w-10 shrink-0 rounded-full bg-[#1C1713]/25 transition-colors duration-300 hover:bg-[#3E8E5A]/60"
                >
                  <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-300" />
                </button>
              </div>
            ))}
          </div>
          {out.length > 0 && <p className="mt-1 text-[10.5px] text-[#1C1713]/45">Flip a switch when the dish is back.</p>}
        </div>
      </div>
    )
  }

  const right = (i: number) => {
    const p = pages[i]
    if (!p) {
      return (
        <div className="flex h-full items-center justify-center px-8 text-center text-sm text-[#1C1713]/55">
          No dishes yet. Add your first one below.
        </div>
      )
    }
    return (
      <div className="flex h-full flex-col px-7 py-7">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-[28px] font-semibold leading-tight text-[#1C1713]">
            {p.category}
            {p.parts > 1 && <span className="ml-1.5 font-sans text-xs font-normal text-[#1C1713]/45">{p.part}/{p.parts}</span>}
          </h3>
        </div>
        <div className="mt-2 h-px w-12" style={{ background: GOLD }} />
        <ul className="mt-3 flex-1 space-y-3.5 overflow-hidden">
          {p.items.map((it) => (
            <li
              key={it.id}
              onClick={() => onToggle?.(it)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  onToggle?.(it)
                }
              }}
              role="button"
              tabIndex={0}
              title={it.available ? 'Click to strike off (sold out)' : 'Click to put back on the menu'}
              className={`-mx-2 cursor-pointer rounded-lg px-2 py-0.5 transition-all duration-300 hover:bg-[#1C1713]/[0.05] ${it.available ? '' : 'opacity-50'}`}
            >
              <div className="flex items-baseline gap-2">
                <span className={`text-[16px] font-medium text-[#1C1713] decoration-[#E0612F] decoration-2 ${it.available ? '' : 'line-through'}`}>{it.name}</span>
                <span className="mb-1 flex-1 border-b border-dotted border-[#1C1713]/30" />
                <span className="font-mono text-[15px] font-semibold text-[#1C1713]">{money(it.price)}</span>
              </div>
              {it.description && <p className="mt-0.5 text-[12.5px] leading-snug text-[#1C1713]/55">{it.description}</p>}
              {!it.available && <p className="mt-0.5 text-[11px] uppercase tracking-wider text-[#E0612F]">Sold out</p>}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-center font-mono text-[11px] text-[#1C1713]/40">
          {i + 1} / {pages.length}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center">
      <div className="max-w-full overflow-x-auto px-2 pb-2">
        <div style={{ width: 2 * W, height: H, perspective: 2600 }} className="relative mx-auto">
          {/* the book slides to the middle when open */}
          <div
            className="absolute inset-0"
            style={{
              transform: `translateX(${open ? 0 : -W / 2}px)`,
              transition: `transform 1.1s ${EASE}`,
            }}
          >
            {/* soft shadow under the book */}
            <div
              className="pointer-events-none absolute left-1/2 rounded-full blur-xl"
              style={{
                bottom: -18,
                height: 26,
                width: open ? 2 * W - 40 : W - 30,
                transform: `translateX(${open ? '-50%' : '0%'})`,
                marginLeft: open ? 0 : W / 2 + 15,
                background: 'rgba(60,35,15,.35)',
                transition: `width 1.1s ${EASE}`,
              }}
            />

            {/* left page (visible once the cover has swung over) */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: W,
                height: H,
                zIndex: 5,
                background: leftPaper,
                borderRadius: '12px 0 0 12px',
                opacity: open ? 1 : 0,
                transition: open ? 'opacity .3s ease .8s' : 'opacity .15s ease',
                boxShadow: '-2px 4px 14px rgba(60,35,15,.18)',
              }}
            >
              {left(leftIdx)}
            </div>

            {/* right page */}
            <div
              style={{
                position: 'absolute',
                left: W,
                top: 0,
                width: W,
                height: H,
                zIndex: 1,
                background: rightPaper,
                borderRadius: '0 12px 12px 0',
                boxShadow: '2px 4px 14px rgba(60,35,15,.18)',
              }}
            >
              {right(rightIdx)}
            </div>

            {/* the cover */}
            <div
              style={{
                position: 'absolute',
                left: W,
                top: 0,
                width: W,
                height: H,
                zIndex: 7,
                transformOrigin: 'left center',
                transformStyle: 'preserve-3d',
                transform: `rotateY(${coverAngle}deg)`,
                transition: `transform ${open ? 1.2 : peek ? 0.5 : 1.1}s ${EASE}`,
              }}
            >
              <button
                type="button"
                onClick={openBook}
                onMouseEnter={() => !open && setPeek(true)}
                onMouseLeave={() => setPeek(false)}
                onFocus={() => !open && setPeek(true)}
                onBlur={() => setPeek(false)}
                disabled={open}
                aria-label="Open the menu book"
                style={{
                  ...face,
                  cursor: open ? 'default' : 'pointer',
                  borderRadius: '4px 14px 14px 4px',
                  background: 'linear-gradient(135deg,#3a281b 0%,#241810 55%,#1C1713 100%)',
                  boxShadow: open ? 'none' : '5px 6px 0 -1px #E9E0C8, 9px 10px 0 -2px #DDD3B8, 0 18px 30px rgba(60,35,15,.35)',
                  border: 'none',
                  padding: 0,
                }}
              >
                <span
                  className="absolute rounded-[8px]"
                  style={{ inset: 14, border: `1px solid ${GOLD}`, opacity: 0.8 }}
                />
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo-white.png" alt="CIGEN" className="w-[150px] max-w-[70%] opacity-95" />
                  <span className="h-px w-10" style={{ background: GOLD }} />
                  <span className="font-display text-[34px] font-light uppercase tracking-[0.3em] text-white">Menu</span>
                </span>
                <span className="absolute inset-x-0 bottom-7 text-center text-[11px] uppercase tracking-[0.22em]" style={{ color: GOLD }}>
                  Tap to open
                </span>
                {/* spine highlight */}
                <span className="absolute inset-y-0 left-0 w-3" style={{ background: 'linear-gradient(90deg,rgba(0,0,0,.45),transparent)' }} />
              </button>

              {/* inside of the cover = the left page once opened */}
              <div
                style={{
                  ...face,
                  transform: 'rotateY(180deg)',
                  background: leftPaper,
                  borderRadius: '12px 0 0 12px',
                }}
              >
                {left(leftIdx)}
              </div>
            </div>

            {/* the page that is being turned */}
            {flip && (
              <div
                style={{
                  position: 'absolute',
                  left: W,
                  top: 0,
                  width: W,
                  height: H,
                  zIndex: 10,
                  transformOrigin: 'left center',
                  transformStyle: 'preserve-3d',
                  transform: `rotateY(${leafAngle}deg)`,
                  transition: flip.phase ? `transform 1s ${EASE}` : 'none',
                }}
              >
                <div style={{ ...face, background: rightPaper, borderRadius: '0 12px 12px 0' }}>{right(leafFront)}</div>
                <div style={{ ...face, transform: 'rotateY(180deg)', background: leftPaper, borderRadius: '12px 0 0 12px' }}>
                  {left(leafBack)}
                </div>
              </div>
            )}

            {/* close button */}
            <button
              type="button"
              onClick={closeBook}
              aria-label="Close the menu book"
              className="absolute grid h-8 w-8 place-items-center rounded-full bg-[#1C1713]/85 text-white transition-opacity duration-300 hover:bg-[#1C1713]"
              style={{ right: 12, top: 12, zIndex: 20, opacity: open && !flip ? 1 : 0, pointerEvents: open && !flip ? 'auto' : 'none' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* page turning buttons */}
      <div
        className="mt-8 flex items-center gap-3 transition-opacity duration-500"
        style={{ opacity: open ? 1 : 0, pointerEvents: open ? 'auto' : 'none' }}
      >
        <button
          type="button"
          onClick={() => goTo(cur - 1)}
          disabled={cur <= 0 || !!flip}
          aria-label="Previous page"
          className="pill-btn grid h-11 w-11 place-items-center rounded-full bg-[#1C1713] text-white disabled:opacity-30"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="min-w-[90px] text-center font-mono text-sm text-[#1C1713]/65">
          {pages.length ? `Page ${cur + 1} of ${pages.length}` : '—'}
        </span>
        <button
          type="button"
          onClick={() => goTo(cur + 1)}
          disabled={cur >= pages.length - 1 || !!flip}
          aria-label="Next page"
          className="pill-btn grid h-11 w-11 place-items-center rounded-full bg-[#1C1713] text-white disabled:opacity-30"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  )
}
