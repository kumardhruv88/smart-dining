'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { SuggestionCard, type SuggestionItem } from './SuggestionCard'

// ─────────────────────────────────────────────────────────────────────────────
// Multilingual content — prompts are written in the chosen language so the
// assistant (which mirrors the guest's language) answers in it too.
// ─────────────────────────────────────────────────────────────────────────────

type Lang = 'en' | 'hi' | 'te'

const LANGS: { id: Lang; label: string; voice: string }[] = [
  { id: 'en', label: 'English', voice: 'en-IN' },
  { id: 'hi', label: 'Hinglish', voice: 'hi-IN' },
  { id: 'te', label: 'Telugu', voice: 'te-IN' },
]

const CONTENT: Record<Lang, {
  title: string
  subtitle: string
  placeholder: string
  starters: { title: string; sub: string; msg: string }[]
  services: { label: string; msg: string }[]
  taps: { label: string; msg: string }[]
  greet: string
}> = {
  en: {
    title: 'What would you like today?',
    subtitle: 'Ask for recommendations, add dishes or place your order. Zara understands English, Hinglish and Telugu-English.',
    placeholder: 'Ask Zara, e.g. "paneer under 300"',
    starters: [
      { title: "Chef's bestsellers", sub: 'Most ordered dishes', msg: 'Show me your bestsellers' },
      { title: 'Veg under ₹300', sub: 'Light on the wallet', msg: 'Veg dishes under 300 rupees' },
      { title: 'Something spicy', sub: 'Bold, fiery flavours', msg: 'Suggest something spicy' },
      { title: 'Order for a group', sub: 'Balanced sharing plan', msg: 'We are 4 people, suggest a meal to share' },
    ],
    services: [
      { label: 'Call waiter', msg: 'Please call the waiter' },
      { label: 'Track order', msg: 'Where is my order?' },
      { label: 'Request bill', msg: 'Can I get the bill?' },
      { label: 'View cart', msg: "What's in my cart?" },
    ],
    taps: [
      { label: 'Spicy', msg: 'Show me spicy popular items' },
      { label: 'Light', msg: 'I want something light' },
      { label: 'Filling', msg: 'I want a filling main course' },
      { label: 'Desserts', msg: 'What desserts do you recommend?' },
      { label: 'Drinks', msg: 'What drinks go well with my order?' },
      { label: 'Vegan', msg: 'Dairy free and vegan options please' },
    ],
    greet: 'hi',
  },
  hi: {
    title: 'Aaj kya khana pasand karenge?',
    subtitle: 'Recommendation maango, dish add karo ya order place karo. Hindi, Hinglish ya English, kisi mein bhi likho.',
    placeholder: 'Zara se poocho, jaise "300 ke andar paneer"',
    starters: [
      { title: 'Bestsellers', sub: 'Sabse zyada order hone wale', msg: 'Sabse best kya hai yahan?' },
      { title: 'Veg ₹300 ke andar', sub: 'Budget friendly', msg: '300 rupaye ke andar veg kuch batao' },
      { title: 'Kuch teekha', sub: 'Spicy aur chatpata', msg: 'Kuch spicy dikhao' },
      { title: 'Group ke liye', sub: 'Sharing ka plan', msg: 'Hum 4 log hain, kya order karein?' },
    ],
    services: [
      { label: 'Waiter bulao', msg: 'Waiter bula do' },
      { label: 'Order status', msg: 'Mera order kab aayega?' },
      { label: 'Bill chahiye', msg: 'Bill de do' },
      { label: 'Cart dikhao', msg: 'Cart dikhao' },
    ],
    taps: [
      { label: 'Teekha', msg: 'Kuch teekha batao' },
      { label: 'Halka', msg: 'Kuch halka khana hai' },
      { label: 'Pet bhar', msg: 'Kuch filling main course batao' },
      { label: 'Meetha', msg: 'Kuch meetha chahiye' },
      { label: 'Drinks', msg: 'Order ke saath kya peena accha rahega?' },
      { label: 'Bina dairy', msg: 'Dairy free kuch batao' },
    ],
    greet: 'namaste',
  },
  te: {
    title: 'Ivala emi tinalani undi?',
    subtitle: 'Recommendations adagandi, dishes add cheyyandi leda order place cheyyandi. Telugu-English lo kuda matladavachu.',
    placeholder: 'Zara ni adagandi, e.g. "spicy ga emaina cheppu"',
    starters: [
      { title: 'Bestsellers', sub: 'Ekkuva order ayye dishes', msg: 'Ikkada best emi undi cheppu' },
      { title: 'Veg ₹300 lopu', sub: 'Budget friendly', msg: '300 rupees lopu veg emaina cheppu' },
      { title: 'Spicy ga', sub: 'Karam ga unde dishes', msg: 'Konchem spicy ga emaina kavali' },
      { title: 'Group kosam', sub: 'Share cheyyadaniki', msg: 'Memu 4 mandi unnam, emi order cheyyali?' },
    ],
    services: [
      { label: 'Waiter ni pilavandi', msg: 'Please call the waiter' },
      { label: 'Order status', msg: 'Naa order eppudu vastundi?' },
      { label: 'Bill kavali', msg: 'Bill ivvandi' },
      { label: 'Cart chupinchu', msg: "What's in my cart?" },
    ],
    taps: [
      { label: 'Spicy', msg: 'Konchem spicy ga emaina cheppu' },
      { label: 'Light', msg: 'Light ga emaina kavali' },
      { label: 'Filling', msg: 'Filling main course cheppu' },
      { label: 'Sweet', msg: 'Sweet emaina kavali' },
      { label: 'Drinks', msg: 'Drinks emi bagundi?' },
    ],
    greet: 'namaskaram',
  },
}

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
  return text.split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**')
      ? <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong>
      : <React.Fragment key={`${key}-${i}`}>{p}</React.Fragment>
  )
}

function FormattedText({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} style={{ height: 6 }} />
        if (/^[•\-*]\s+/.test(trimmed)) {
          return <div key={i} className="zara-li">{renderInline(trimmed.replace(/^[•\-*]\s+/, ''), `l${i}`)}</div>
        }
        if (/^(subtotal|total|estimated)\b/i.test(trimmed)) {
          return <div key={i} className="zara-total">{renderInline(trimmed, `t${i}`)}</div>
        }
        return <p key={i} className="zara-p">{renderInline(line, `p${i}`)}</p>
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

  const [lang, setLang] = useState<Lang>('en')
  const [input, setInput] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const recognitionRef = useRef<any>(null)
  const greetedRef = useRef(false)
  const c = CONTENT[lang]

  // Remember language choice
  useEffect(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem('zaraLang') : null
    if (saved === 'en' || saved === 'hi' || saved === 'te') setLang(saved)
  }, [])
  const chooseLang = (l: Lang) => {
    setLang(l)
    localStorage.setItem('zaraLang', l)
  }

  // Voice input in the selected language
  useEffect(() => {
    if (typeof window === 'undefined') return
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) return
    const rec = new SR()
    rec.continuous = false
    rec.interimResults = false
    rec.lang = LANGS.find((l) => l.id === lang)?.voice ?? 'en-IN'
    rec.onstart = () => setIsListening(true)
    rec.onresult = (e: any) => {
      const transcript = e.results[0][0].transcript
      setInput((prev) => (prev.trim() ? prev + ' ' : '') + transcript)
    }
    rec.onerror = () => setIsListening(false)
    rec.onend = () => setIsListening(false)
    recognitionRef.current = rec
  }, [lang])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [chatMessages, isBusy])

  useEffect(() => {
    if (!isChatOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setChatOpen(false) }
    window.addEventListener('keydown', onKey)
    setTimeout(() => inputRef.current?.focus(), 250)
    return () => window.removeEventListener('keydown', onKey)
  }, [isChatOpen, setChatOpen])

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
      addToast(action.endsWith('bill') ? 'Bill requested. Staff are on the way.' : 'Staff notified. Someone is coming to your table.', 'success')
    } else if (action.startsWith('redirect:')) {
      const url = action.slice('redirect:'.length)
      setTimeout(() => { window.location.href = url }, 2200)
    }
  }, [refreshCart, addToast])

  const send = useCallback(async (text: string, opts: { hidden?: boolean; retryOf?: string } = {}) => {
    const message = text.trim()
    if (!message || isBusy) return
    if (!sessionId) {
      addToast('Connecting to your table. Please try again in a moment.', 'warning')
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
        text: "I couldn't connect just now. Please retry, or continue ordering from the menu.",
        failed: true, retryText: message, pending: false,
      })
    } finally {
      setIsBusy(false)
    }
  }, [isBusy, sessionId, addChatMessage, patchChatMessage, addToast, setCart, handleAction])

  useEffect(() => {
    if (isChatOpen && sessionId && chatMessages.length === 0 && !greetedRef.current) {
      greetedRef.current = true
      send(c.greet, { hidden: true })
    }
  }, [isChatOpen, sessionId, chatMessages.length, send, c.greet])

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
  const showWelcome = !visible.some((m) => m.sender === 'user')

  return (
    <div className="zara-root" role="dialog" aria-modal="true" aria-label="Chat with Zara">
      <div className="zara-backdrop" onClick={() => setChatOpen(false)} />

      <section className="zara-panel">
        <header className="zara-header">
          <div>
            <div className="zara-header__name">Zara</div>
            <div className="zara-header__status">
              <span className="zara-online" />Dining assistant{tableId ? ` · Table ${tableId}` : ''}
            </div>
          </div>
          <div className="zara-header__actions">
            <button className="zara-text-btn" onClick={resetChat}>New chat</button>
            <button className="zara-text-btn" onClick={() => setChatOpen(false)}>Close</button>
          </div>
        </header>

        <div className="zara-langbar" role="tablist" aria-label="Language">
          {LANGS.map((l) => (
            <button
              key={l.id}
              role="tab"
              aria-selected={lang === l.id}
              className={`zara-lang ${lang === l.id ? 'zara-lang--active' : ''}`}
              onClick={() => chooseLang(l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>

        <div ref={scrollRef} className="zara-scroll">
          {showWelcome && (
            <div className="zara-welcome">
              <h3 className="zara-welcome__title">{c.title}</h3>
              <p className="zara-welcome__sub">{c.subtitle}</p>
              <div className="zara-starters">
                {c.starters.map((s) => (
                  <button key={s.title} className="zara-starter" onClick={() => send(s.msg)} disabled={isBusy}>
                    <span className="zara-starter__title">{s.title}</span>
                    <span className="zara-starter__sub">{s.sub}</span>
                  </button>
                ))}
              </div>
              <div className="zara-section-label">Table service</div>
              <div className="zara-services">
                {c.services.map((s) => (
                  <button key={s.label} className="zara-service" onClick={() => send(s.msg)} disabled={isBusy}>
                    {s.label}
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
                  <div className="zara-bubble zara-bubble--bot zara-typing" aria-label="Zara is typing">
                    <span /><span /><span />
                  </div>
                </div>
              )
            }
            return (
              <div key={msg.id} className={`zara-row ${isUser ? 'zara-row--user' : ''}`}>
                <div className="zara-col">
                  {!isUser && <span className="zara-sender">Zara</span>}
                  <div className={`zara-bubble ${isUser ? 'zara-bubble--user' : 'zara-bubble--bot'} ${msg.failed ? 'zara-bubble--error' : ''}`}>
                    <FormattedText text={msg.text} />
                    {msg.failed && msg.retryText && (
                      <button className="zara-retry" onClick={() => send(msg.retryText!, { retryOf: msg.id })} disabled={isBusy}>
                        Retry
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

        <footer className="zara-composer">
          <div className="zara-taps no-scrollbar">
            {c.taps.map((t) => (
              <button key={t.label} className="zara-chip" onClick={() => send(t.msg)} disabled={isBusy}>
                {t.label}
              </button>
            ))}
          </div>
          <form className="zara-inputbar" onSubmit={(e) => { e.preventDefault(); send(input) }}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input) } }}
              placeholder={isListening ? 'Listening…' : c.placeholder}
              maxLength={500}
              rows={1}
              aria-label="Message Zara"
            />
            <button type="button" onClick={toggleListening}
                    className={`zara-text-btn zara-voice ${isListening ? 'zara-voice--live' : ''}`}>
              {isListening ? 'Stop' : 'Voice'}
            </button>
            <button type="submit" className="zara-send" disabled={!input.trim() || isBusy}>
              Send
            </button>
          </form>
          <div className="zara-disclaimer">Zara can make mistakes. Please confirm allergens with our staff.</div>
        </footer>
      </section>
    </div>
  )
}
