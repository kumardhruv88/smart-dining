'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { SuggestionCard, type SuggestionItem } from './SuggestionCard'
import {
  ArrowUp, BellRing, ChefHat, Flame, Leaf, Mic, MicOff, Receipt, RotateCcw,
  ShoppingBag, Sparkles, Timer, Users, X,
} from 'lucide-react'

// ─────────────────────────────────────────────────────────────────────────────
// Static content
// ─────────────────────────────────────────────────────────────────────────────

const STARTERS = [
  { icon: ChefHat, title: "Chef's bestsellers", sub: 'What everyone orders', msg: 'Show me your bestsellers' },
  { icon: Leaf, title: 'Veg under ₹300', sub: 'Light on the wallet', msg: 'Veg dishes under 300 rupees' },
  { icon: Flame, title: 'Something spicy', sub: 'Turn up the heat', msg: 'Suggest something spicy' },
  { icon: Users, title: 'Order for a group', sub: 'Balanced sharing plan', msg: 'We are 4 people, suggest a meal to share' },
]

const SERVICE_ACTIONS = [
  { icon: BellRing, label: 'Call waiter', msg: 'Please call the waiter' },
  { icon: Timer, label: 'Track order', msg: 'Where is my order?' },
  { icon: Receipt, label: 'Ask for bill', msg: 'Can I get the bill?' },
  { icon: ShoppingBag, label: 'My cart', msg: "What's in my cart?" },
]

const QUICK_TAPS = [
  { label: '🌶️ Spicy', msg: 'Show me spicy popular items' },
  { label: '🥗 Light', msg: 'I want something light' },
  { label: '🍛 Filling', msg: 'I want a filling main course' },
  { label: '🍨 Dessert', msg: 'What desserts do you recommend?' },
  { label: '🥤 Drinks', msg: "What drinks go well with my order?" },
  { label: '⭐ Bestsellers', msg: 'Show me the bestsellers' },
  { label: '🌱 Vegan', msg: 'Dairy free and vegan options please' },
]

type ChatMsg = {
  id: string
  sender: 'user' | 'Zara' | string
  text: string
  timestamp: Date | string
  suggestions?: SuggestionItem[]
  quickReplies?: string[]
  failed?: boolean
  retryText?: string
  pending?: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Light formatting: bullet lines + **bold**
// ─────────────────────────────────────────────────────────────────────────────

function renderInline(text: string, key: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**')
      ? <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong>
      : <React.Fragment key={`${key}-${i}`}>{p}</React.Fragment>
  )
}

function FormattedText({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <>
      {lines.map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} style={{ height: 6 }} />
        if (/^[•\-*]\s+/.test(trimmed)) {
          return (
            <div key={i} className="zara-li">
              <span className="zara-li__dot" />
              <span>{renderInline(trimmed.replace(/^[•\-*]\s+/, ''), `l${i}`)}</span>
            </div>
          )
        }
        if (/^(subtotal|total)\b/i.test(trimmed)) {
          return <div key={i} className="zara-total">{renderInline(trimmed, `t${i}`)}</div>
        }
        return <p key={i} style={{ margin: 0 }}>{renderInline(line, `p${i}`)}</p>
      })}
    </>
  )
}

function timeLabel(ts: Date | string) {
  const d = typeof ts === 'string' ? new Date(ts) : ts
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export function ChatDrawer() {
  const {
    isChatOpen, setChatOpen, sessionId, tableId, setCart, chatMessages,
    addChatMessage, patchChatMessage, clearChat, addToast,
  } = useAppStore()
  const messages = chatMessages as ChatMsg[]

  const [input, setInput] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const recognitionRef = useRef<any>(null)
  const greetedRef = useRef(false)

  // ── Voice input (Web Speech API; Indian English understands Hinglish best) ──
  useEffect(() => {
    if (typeof window === 'undefined') return
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) return
    const rec = new SR()
    rec.continuous = false
    rec.interimResults = false
    rec.lang = 'en-IN'
    rec.onstart = () => setIsListening(true)
    rec.onresult = (e: any) => {
      const transcript = e.results[0][0].transcript
      setInput((prev) => (prev.trim() ? prev + ' ' : '') + transcript)
    }
    rec.onerror = () => setIsListening(false)
    rec.onend = () => setIsListening(false)
    recognitionRef.current = rec
  }, [])

  // ── Autoscroll ──
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [chatMessages, isBusy])

  // ── Esc to close, focus input on open ──
  useEffect(() => {
    if (!isChatOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setChatOpen(false) }
    window.addEventListener('keydown', onKey)
    setTimeout(() => inputRef.current?.focus(), 250)
    return () => window.removeEventListener('keydown', onKey)
  }, [isChatOpen, setChatOpen])

  // ── Auto-grow textarea ──
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = Math.min(el.scrollHeight, 112) + 'px'
  }, [input])

  const refreshCart = useCallback(async () => {
    if (!sessionId) return
    try {
      const r = await fetch(`/api/session/${sessionId}/cart`)
      const data = await r.json()
      if (data?.items) setCart(data.items, data.total ?? 0, data.gst ?? 0)
    } catch { /* non-fatal */ }
  }, [sessionId, setCart])

  const handleAction = useCallback((action: string) => {
    if (action === 'cart_updated') {
      refreshCart()
    } else if (action.startsWith('call_waiter')) {
      addToast(action.endsWith('bill') ? 'Bill requested — staff are on the way 🧾' : 'Staff notified — someone is coming 🙋', 'success')
    } else if (action.startsWith('redirect:')) {
      const url = action.slice('redirect:'.length)
      setTimeout(() => { window.location.href = url }, 2200)
    }
  }, [refreshCart, addToast])

  const send = useCallback(async (text: string, opts: { hidden?: boolean; retryOf?: string } = {}) => {
    const message = text.trim()
    if (!message || isBusy) return
    if (!sessionId) {
      addToast('Still connecting to your table — try again in a second.', 'warning')
      return
    }

    if (opts.retryOf) patchChatMessage(opts.retryOf, { failed: false, text: '', pending: true })
    if (!opts.hidden && !opts.retryOf) {
      addChatMessage({ id: `u_${Date.now()}`, sender: 'user', text: message, timestamp: new Date() })
    }
    setInput('')
    setIsBusy(true)

    const zaraId = opts.retryOf ?? `z_${Date.now()}`
    if (!opts.retryOf) {
      addChatMessage({ id: zaraId, sender: 'Zara', text: '', suggestions: [], timestamp: new Date(), pending: true })
    }

    let fullText = ''
    let suggestions: SuggestionItem[] = []
    let quickReplies: string[] = []
    let action = ''

    const applyMeta = (meta: any) => {
      if (!meta) return
      if (Array.isArray(meta.suggestions)) suggestions = meta.suggestions
      if (Array.isArray(meta.quickReplies)) quickReplies = meta.quickReplies
      if (meta.action) action = meta.action
      if (meta.clearCart) setCart([], 0, 0)
    }

    try {
      const res = await fetch(`/api/session/${sessionId}/ai/stream?message=${encodeURIComponent(message)}`)
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let done = false

      while (!done) {
        const chunk = await reader.read()
        if (chunk.done) break
        buffer += decoder.decode(chunk.value, { stream: true })

        let boundary = buffer.indexOf('\n\n')
        while (boundary !== -1) {
          const event = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          boundary = buffer.indexOf('\n\n')
          if (!event.startsWith('data: ')) continue

          const payload = event.slice(6).trim()
          if (payload === '[DONE]') { done = true; break }
          try {
            const parsed = JSON.parse(payload)
            if (typeof parsed === 'string' && parsed.includes('__json_meta')) {
              applyMeta(JSON.parse(parsed).__json_meta)
            } else if (typeof parsed === 'string' && parsed.startsWith('{"message"')) {
              const obj = JSON.parse(parsed)
              fullText += obj.message ?? ''
              if (obj.suggestions) suggestions = obj.suggestions
            } else if (typeof parsed === 'string') {
              fullText += parsed
            } else if (parsed?.__json_meta) {
              applyMeta(parsed.__json_meta)
            }
            patchChatMessage(zaraId, { text: fullText.trimStart(), suggestions, quickReplies, pending: false })
          } catch { /* ignore partial frames */ }
        }
      }

      if (!fullText.trim()) throw new Error('Empty reply')
      if (action) handleAction(action)
    } catch (err) {
      console.error('[Zara] chat failed', err)
      patchChatMessage(zaraId, {
        text: "I couldn't reach the kitchen brain just now. Tap retry, or keep ordering from the menu.",
        failed: true, retryText: message, pending: false,
      })
    } finally {
      setIsBusy(false)
    }
  }, [isBusy, sessionId, addChatMessage, patchChatMessage, addToast, setCart, handleAction])

  // ── Greeting on first open ──
  useEffect(() => {
    if (isChatOpen && sessionId && chatMessages.length === 0 && !greetedRef.current) {
      greetedRef.current = true
      send('hi', { hidden: true })
    }
  }, [isChatOpen, sessionId, chatMessages.length, send])

  const handleAddSuggestion = useCallback(async (item: SuggestionItem) => {
    if (!sessionId) return false
    const displayName = (typeof window !== 'undefined' && sessionStorage.getItem('displayName')) || 'Guest'
    try {
      const res = await fetch(`/api/session/${sessionId}/cart`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ menuItemId: item.itemId, quantity: 1, addedBy: displayName }),
      })
      if (!res.ok) throw new Error('add failed')
      useAppStore.getState().addCartItem({
        quantity: 1, addedBy: displayName,
        menuItem: { id: item.itemId, name: item.name, price: Number(item.price), imageUrl: item.imageUrl },
      })
      addToast(`${item.name} added to cart`, 'success', 2000)
      return true
    } catch {
      return false
    }
  }, [sessionId, addToast])

  const resetChat = () => {
    greetedRef.current = false
    clearChat()
  }

  const toggleListening = () => {
    if (!recognitionRef.current) {
      addToast('Voice input works in Chrome, Edge and Safari.', 'info')
      return
    }
    if (isListening) recognitionRef.current.stop()
    else recognitionRef.current.start()
  }

  if (!isChatOpen) return null

  const visible = messages.filter((m) => !(m.sender === 'Zara' && !m.text && !m.pending))
  const lastZara = [...visible].reverse().find((m) => m.sender !== 'user')
  const userCount = visible.filter((m) => m.sender === 'user').length
  const showWelcome = userCount === 0

  return (
    <div className="zara-root" role="dialog" aria-modal="true" aria-label="Chat with Zara">
      <div className="zara-backdrop" onClick={() => setChatOpen(false)} />

      <section className="zara-panel">
        {/* Header */}
        <header className="zara-header">
          <div className="zara-header__id">
            <div className="zara-avatar zara-avatar--lg"><Sparkles size={20} /></div>
            <div>
              <div className="zara-header__name">Zara</div>
              <div className="zara-header__status">
                <span className="zara-online" /> AI dining assistant{tableId ? ` · Table ${tableId}` : ''}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="zara-icon-btn" onClick={resetChat} title="New conversation" aria-label="New conversation">
              <RotateCcw size={16} />
            </button>
            <button className="zara-icon-btn" onClick={() => setChatOpen(false)} title="Close" aria-label="Close chat">
              <X size={18} />
            </button>
          </div>
        </header>

        {/* Messages */}
        <div ref={scrollRef} className="zara-scroll">
          {showWelcome && (
            <div className="zara-welcome">
              <div className="zara-welcome__hero">
                <div className="zara-welcome__eyebrow">Your table assistant</div>
                <h3>Hungry? Let&apos;s find your perfect meal.</h3>
                <p>Ask in English or Hinglish — “kuch spicy dikhao”, “2 butter naan add karo”, or tap below.</p>
              </div>
              <div className="zara-starters">
                {STARTERS.map(({ icon: Icon, title, sub, msg }) => (
                  <button key={title} className="zara-starter" onClick={() => send(msg)} disabled={isBusy}>
                    <span className="zara-starter__icon"><Icon size={18} /></span>
                    <span className="zara-starter__title">{title}</span>
                    <span className="zara-starter__sub">{sub}</span>
                  </button>
                ))}
              </div>
              <div className="zara-services">
                {SERVICE_ACTIONS.map(({ icon: Icon, label, msg }) => (
                  <button key={label} className="zara-service" onClick={() => send(msg)} disabled={isBusy}>
                    <Icon size={15} /> {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {visible.map((msg) => {
            const isUser = msg.sender === 'user'
            if (msg.pending && !msg.text) {
              return (
                <div key={msg.id} className="zara-row">
                  <div className="zara-avatar"><Sparkles size={13} /></div>
                  <div className="zara-bubble zara-bubble--bot zara-typing" aria-label="Zara is typing">
                    <span /><span /><span />
                  </div>
                </div>
              )
            }
            return (
              <div key={msg.id} className={`zara-row ${isUser ? 'zara-row--user' : ''}`}>
                {!isUser && <div className="zara-avatar"><Sparkles size={13} /></div>}
                <div className="zara-col">
                  <div className={`zara-bubble ${isUser ? 'zara-bubble--user' : 'zara-bubble--bot'} ${msg.failed ? 'zara-bubble--error' : ''}`}>
                    <FormattedText text={msg.text} />
                    {msg.failed && msg.retryText && (
                      <button className="zara-retry" onClick={() => send(msg.retryText!, { retryOf: msg.id })} disabled={isBusy}>
                        <RotateCcw size={12} /> Retry
                      </button>
                    )}
                  </div>

                  {!!msg.suggestions?.length && (
                    <div className="zara-cards no-scrollbar">
                      {msg.suggestions.map((s) => (
                        <SuggestionCard key={s.itemId} {...s} onAdd={handleAddSuggestion} />
                      ))}
                    </div>
                  )}

                  {msg === lastZara && !!msg.quickReplies?.length && !isBusy && (
                    <div className="zara-replies">
                      {msg.quickReplies.map((q) => (
                        <button key={q} className="zara-chip zara-chip--accent" onClick={() => send(q)}>{q}</button>
                      ))}
                    </div>
                  )}

                  <span className={`zara-time ${isUser ? 'zara-time--right' : ''}`}>{timeLabel(msg.timestamp)}</span>
                </div>
              </div>
            )
          })}
        </div>

        {/* Composer */}
        <footer className="zara-composer">
          <div className="zara-taps no-scrollbar">
            {QUICK_TAPS.map((qt) => (
              <button key={qt.label} className="zara-chip" onClick={() => send(qt.msg)} disabled={isBusy}>
                {qt.label}
              </button>
            ))}
          </div>
          <form
            className="zara-inputbar"
            onSubmit={(e) => { e.preventDefault(); send(input) }}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input) } }}
              placeholder={isListening ? 'Listening…' : 'Ask Zara — “paneer under ₹300”'}
              maxLength={500}
              rows={1}
              aria-label="Message Zara"
            />
            <button type="button" onClick={toggleListening}
                    className={`zara-icon-btn ${isListening ? 'zara-icon-btn--live' : ''}`}
                    aria-label={isListening ? 'Stop voice input' : 'Voice input'}>
              {isListening ? <MicOff size={17} /> : <Mic size={17} />}
            </button>
            <button type="submit" className="zara-send" disabled={!input.trim() || isBusy} aria-label="Send">
              <ArrowUp size={18} strokeWidth={2.5} />
            </button>
          </form>
          <div className="zara-disclaimer">Zara can make mistakes — check allergens with staff.</div>
        </footer>
      </section>
    </div>
  )
}
