// Soft orange orbs that drift and merge behind frosted glass.
// Three orbs move on different, unrelated loop lengths, so their pattern never visibly repeats.
// "card" = small glass panels (charts), "page" = a whole page backdrop (login).
export default function GlowOrbs({ variant = 'card' }: { variant?: 'card' | 'page' }) {
  const page = variant === 'page'
  const orbs = page
    ? [
        { cls: 'orb-a', size: [760, 760], pos: { left: -128, top: -144 }, blur: 30, c: '#f0922f', stop: 68, op: 1 },
        { cls: 'orb-b', size: [820, 820], pos: { right: -160, top: 112 }, blur: 36, c: '#c4481f', stop: 66, op: 1 },
        { cls: 'orb-c', size: [760, 620], pos: { left: '30%', bottom: -320 }, blur: 44, c: '#f6c15a', stop: 64, op: 0.8 },
      ]
    : [
        { cls: 'orb-a', size: [520, 520], pos: { left: -96, top: -112 }, blur: 24, c: '#f0922f', stop: 68, op: 1 },
        { cls: 'orb-b', size: [560, 560], pos: { right: -112, top: 20 }, blur: 28, c: '#c4481f', stop: 66, op: 1 },
        { cls: 'orb-c', size: [420, 380], pos: { left: '35%', bottom: -160 }, blur: 30, c: '#f6c15a', stop: 64, op: 0.7 },
      ]
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ isolation: 'isolate' }}>
      {orbs.map((o) => (
        <div
          key={o.cls}
          className={`orb ${o.cls}`}
          style={{
            width: o.size[0],
            height: o.size[1],
            ...o.pos,
            opacity: o.op,
            filter: `blur(${o.blur}px)`,
            background: `radial-gradient(circle,${o.c} 0%,${o.c}00 ${o.stop}%)`,
          }}
        />
      ))}
    </div>
  )
}
