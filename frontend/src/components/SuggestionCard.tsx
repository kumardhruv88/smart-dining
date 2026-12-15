import React, { useState } from 'react'
import { Check, Plus, Star } from 'lucide-react'
import { resolveFoodImage, SAFE_FOOD_IMAGE } from '@/lib/food-image'

const FALLBACK_IMG = SAFE_FOOD_IMAGE

/** Indian FSSAI-style food marker: green square/dot = veg, red square/triangle = non-veg. */
export function FoodTypeMarker({ veg, size = 14 }: { veg?: boolean | null; size?: number }) {
  if (veg === undefined || veg === null) return null
  const color = veg ? '#0F8A43' : '#C0392B'
  return (
    <span
      aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'}
      title={veg ? 'Veg' : 'Non-veg'}
      style={{
        width: size, height: size, border: `1.5px solid ${color}`, borderRadius: 3,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, background: '#fff',
      }}
    >
      {veg ? (
        <span style={{ width: size * 0.45, height: size * 0.45, borderRadius: '50%', background: color }} />
      ) : (
        <span style={{
          width: 0, height: 0, borderLeft: `${size * 0.26}px solid transparent`,
          borderRight: `${size * 0.26}px solid transparent`, borderBottom: `${size * 0.45}px solid ${color}`,
        }} />
      )}
    </span>
  )
}

export interface SuggestionItem {
  itemId: string
  name: string
  price: number
  reason?: string
  imageUrl?: string
  veg?: boolean | null
  bestseller?: boolean
  description?: string
}

interface SuggestionCardProps extends SuggestionItem {
  onAdd: (item: SuggestionItem) => Promise<boolean>
}

export function SuggestionCard(props: SuggestionCardProps) {
  const { name, price, reason, imageUrl, veg, bestseller, onAdd } = props
  const [count, setCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const handleAdd = async () => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    const ok = await onAdd(props)
    setBusy(false)
    if (ok) setCount((c) => c + 1)
    else setFailed(true)
  }

  return (
    <div className="zara-card">
      <div className="zara-card__media">
        <img src={resolveFoodImage(name, '', imageUrl, 400)} alt={name} loading="lazy"
             onError={(e) => { (e.currentTarget as HTMLImageElement).src = FALLBACK_IMG }} />
        {bestseller && (
          <span className="zara-card__badge"><Star size={10} fill="currentColor" /> Bestseller</span>
        )}
      </div>

      <div className="zara-card__body">
        <div className="zara-card__title">
          <FoodTypeMarker veg={veg} size={13} />
          <span title={name}>{name}</span>
        </div>
        {reason && <p className="zara-card__reason">{reason}</p>}

        <div className="zara-card__footer">
          <span className="zara-card__price">₹{Math.round(Number(price))}</span>
          <button
            onClick={handleAdd}
            disabled={busy}
            className={`zara-add ${count > 0 ? 'zara-add--done' : ''}`}
            aria-label={`Add ${name} to cart`}
          >
            {busy ? '…' : count > 0 ? (<><Check size={13} strokeWidth={3} /> {count}</>) : (<>ADD <Plus size={12} strokeWidth={3} /></>)}
          </button>
        </div>
        {failed && <span className="zara-card__error">Couldn&apos;t add — try again</span>}
      </div>
    </div>
  )
}
