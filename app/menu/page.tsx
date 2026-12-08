'use client'

import { useEffect, useState } from 'react'
import Shell, { SkeletonRows } from '@/components/Shell'
import CountUp from '@/components/CountUp'
import MenuBook from '@/components/MenuBook'
import { supabase } from '@/lib/supabase'
import { money } from '@/lib/format'

type Item = {
  id: string
  name: string
  price: number
  description: string | null
  category: string | null
  available: boolean
}

export default function MenuPage() {
  const [items, setItems] = useState<Item[]>([])
  const [restaurantId, setRestaurantId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')

  async function load() {
    const { data, error } = await supabase.from('menu_items').select('*').order('category').order('name')
    if (error) setError(error.message)
    else setItems(data as Item[])

    const { data: member } = await supabase.from('restaurant_members').select('restaurant_id').limit(1).maybeSingle()
    if (member) setRestaurantId(member.restaurant_id as string)
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  async function toggle(item: Item) {
    setError('')
    const { error } = await supabase.from('menu_items').update({ available: !item.available }).eq('id', item.id)
    if (error) return setError(error.message + ' (see the SQL step: editing needs permission policies)')
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, available: !i.available } : i)))
  }

  async function saveDescription(item: Item) {
    setError('')
    const text = draft.trim()
    const { error } = await supabase.from('menu_items').update({ description: text || null }).eq('id', item.id)
    if (error) return setError(error.message + ' (see the SQL step: editing needs permission policies)')
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, description: text || null } : i)))
    setEditId(null)
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!restaurantId) return setError('Could not find your restaurant.')
    setSaving(true)
    const { error } = await supabase.from('menu_items').insert({
      restaurant_id: restaurantId,
      name: name.trim(),
      price: Number(price),
      category: category.trim() || null,
      description: description.trim() || null,
      available: true,
    })
    setSaving(false)
    if (error) return setError(error.message + ' (see the SQL step: editing needs permission policies)')
    setName('')
    setPrice('')
    setCategory('')
    setDescription('')
    load()
  }

  const groups = items.reduce<Record<string, Item[]>>((acc, i) => {
    const key = i.category || 'Other'
    ;(acc[key] ||= []).push(i)
    return acc
  }, {})

  const input =
    'h-12 w-full rounded-full border border-[#1C1713]/15 bg-white/60 px-5 text-[15px] outline-none transition placeholder:text-[#1C1713]/40 focus:border-[#1C1713]/60 focus:bg-white'

  const soldOut = items.filter((i) => !i.available).length
  const available = items.length - soldOut

  return (
    <Shell title="Menu" subtitle={!loading ? `${Object.keys(groups).length} categories` : undefined}>
      {/* Summary tiles */}
      <div className="rise grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6" style={{ '--d': '40ms' } as React.CSSProperties}>
        <div className="flex h-[120px] flex-col justify-between rounded-[28px] bg-[#E0612F] p-6 text-white">
          <span className="text-sm opacity-90">Menu items</span>
          <span className="font-display text-[44px] font-semibold leading-none">
            <CountUp key={`t-${items.length}`} value={items.length} duration={500} />
          </span>
        </div>
        <div className="flex h-[120px] flex-col justify-between rounded-[28px] bg-[#1C1713] p-6 text-white">
          <span className="text-sm text-white/70">Available now</span>
          <span className="font-display text-[44px] font-semibold leading-none text-[#7BD39B]">
            <CountUp key={`a-${available}`} value={available} duration={500} />
          </span>
        </div>
        <div className="flex h-[120px] flex-col justify-between rounded-[28px] bg-[#E4DAC0] p-6">
          <span className="text-sm text-[#1C1713]/60">Sold out</span>
          <span className="font-display text-[44px] font-semibold leading-none">
            <CountUp key={`s-${soldOut}`} value={soldOut} duration={500} />
          </span>
        </div>
      </div>

      {/* A little book: tap the cover to open the live menu */}
      <section
        className="rise mb-8 rounded-[28px] bg-[#E4DAC0] px-6 pb-8 pt-6"
        style={{ '--d': '60ms' } as React.CSSProperties}
      >
        <h2 className="font-display text-2xl font-semibold">Menu book</h2>
        <p className="mb-6 text-sm text-navy/60">Tap the book to open it. It shows the dishes you have added, just as guests would read them.</p>
        <MenuBook items={items} onToggle={toggle} />
      </section>

      <form
        onSubmit={addItem}
        className="rise mb-8 grid gap-3 rounded-[28px] bg-[#FBF6E8] p-6 sm:grid-cols-2"
        style={{ '--d': '80ms' } as React.CSSProperties}
      >
        <h2 className="sm:col-span-2 font-display text-2xl font-semibold">Add a new item</h2>
        <input className={input} placeholder="Item name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input
          className={`${input} font-mono`}
          placeholder="Price"
          type="number"
          min="0"
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          required
        />
        <input className={input} placeholder="Category (e.g. Starters)" value={category} onChange={(e) => setCategory(e.target.value)} />
        <input className={input} placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
        <button
          disabled={saving}
          className="pill-btn sm:col-span-2 mt-1 flex h-14 items-center justify-between rounded-full bg-[#1C1713] pl-6 pr-2 text-[15px] font-medium text-white disabled:opacity-60"
        >
          <span>{saving ? 'Adding...' : 'Add item'}</span>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-marigold">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1C1108" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
        </button>
      </form>

      {loading && <SkeletonRows count={4} height="h-16" />}
      {error && <p className="text-red-600 mb-4">{error}</p>}
      {!loading && items.length === 0 && (
        <div className="rounded-[28px] border border-dashed border-navy/20 p-10 text-center text-navy/55">
          No menu items yet. Add your first one above.
        </div>
      )}

      <div className="space-y-8">
        {Object.entries(groups).map(([cat, list], g) => (
          <section key={cat} className="rise" style={{ '--d': `${120 + g * 80}ms` } as React.CSSProperties}>
            <div className="mb-3 flex items-center gap-3">
              <h2 className="font-display text-2xl font-semibold">{cat}</h2>
              <span className="rounded-full bg-[#E4DAC0] px-2.5 py-0.5 font-mono text-xs">{list.length}</span>
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {list.map((i) => (
                <div
                  key={i.id}
                  className={`lift flex items-center justify-between gap-4 rounded-[24px] border border-transparent bg-[#FBF6E8] px-5 py-4 transition-opacity ${
                    i.available ? '' : 'opacity-60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] font-medium">
                      {i.name}
                      {!i.available && (
                        <span className="ml-2 rounded-full bg-[#1C1713] px-2 py-0.5 align-middle text-[11px] font-normal text-white">Sold out</span>
                      )}
                    </p>
                    {editId === i.id ? (
                      <div className="mt-2">
                        <textarea
                          autoFocus
                          rows={2}
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          placeholder="Describe the dish"
                          className="w-full resize-none rounded-2xl border border-[#1C1713]/20 bg-white/70 px-3 py-2 text-sm outline-none focus:border-[#1C1713]/60"
                        />
                        <div className="mt-2 flex gap-2">
                          <button onClick={() => saveDescription(i)} className="pill-btn rounded-full bg-[#1C1713] px-4 py-1.5 text-xs font-medium text-white">
                            Save
                          </button>
                          <button onClick={() => setEditId(null)} className="rounded-full bg-[#E4DAC0] px-4 py-1.5 text-xs font-medium">
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-0.5 flex items-start gap-2">
                        <p className="text-sm text-navy/55">{i.description || <span className="italic text-navy/35">No description</span>}</p>
                        <button
                          onClick={() => {
                            setEditId(i.id)
                            setDraft(i.description || '')
                          }}
                          aria-label={`Edit ${i.name} description`}
                          title="Edit description"
                          className="mt-0.5 shrink-0 rounded-full p-1 text-navy/45 transition hover:bg-[#E4DAC0] hover:text-[#1C1713]"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-5">
                    <p className="font-mono text-lg font-semibold">{money(i.price)}</p>
                    <button
                      onClick={() => toggle(i)}
                      role="switch"
                      aria-checked={i.available}
                      aria-label={`${i.name} availability`}
                      className={`relative h-7 w-12 rounded-full transition-colors duration-300 ${
                        i.available ? 'bg-[#3E8E5A]' : 'bg-[#1C1713]/25'
                      }`}
                    >
                      <span
                        className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform duration-300 ${
                          i.available ? 'translate-x-5' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Shell>
  )
}
