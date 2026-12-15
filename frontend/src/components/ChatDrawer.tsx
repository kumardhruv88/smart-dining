'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useAppStore } from '@/store'
import { SuggestionCard, type SuggestionItem } from './SuggestionCard'

// ─────────────────────────────────────────────────────────────────────────────
// Multilingual content. The picked language is sent to the backend, which
// replies in it (native script for regional languages; dish names stay as-is).
// ─────────────────────────────────────────────────────────────────────────────

type Lang = 'en' | 'hing' | 'hi' | 'te' | 'ta' | 'kn' | 'bn' | 'mr'

const LANGS: { id: Lang; label: string; api: string; voice: string }[] = [
  { id: 'en', label: 'English', api: 'english', voice: 'en-IN' },
  { id: 'hing', label: 'Hinglish', api: 'hinglish', voice: 'hi-IN' },
  { id: 'hi', label: 'हिन्दी', api: 'hindi', voice: 'hi-IN' },
  { id: 'te', label: 'తెలుగు', api: 'telugu', voice: 'te-IN' },
  { id: 'ta', label: 'தமிழ்', api: 'tamil', voice: 'ta-IN' },
  { id: 'kn', label: 'ಕನ್ನಡ', api: 'kannada', voice: 'kn-IN' },
  { id: 'bn', label: 'বাংলা', api: 'bengali', voice: 'bn-IN' },
  { id: 'mr', label: 'मराठी', api: 'marathi', voice: 'mr-IN' },
]
const LANG_IDS = LANGS.map((l) => l.id) as string[]

type Starter = { title: string; sub: string; msg: string }
type Tap = { label: string; msg: string }

const CONTENT: Record<Lang, {
  title: string
  subtitle: string
  placeholder: string
  starters: Starter[]
  services: Tap[]
  taps: Tap[]
  greet: string
}> = {
  en: {
    title: 'What are you craving today?',
    subtitle: 'Ask for recommendations, add dishes or place your order. Pick any language above and Zara will reply in it.',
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
  hing: {
    title: 'Aaj kya khane ka mood hai?',
    subtitle: 'Recommendation maango, dish add karo ya order place karo. Zara Hinglish mein baat karegi.',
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
    ],
    greet: 'namaste',
  },
  hi: {
    title: 'आज क्या खाना पसंद करेंगे?',
    subtitle: 'सुझाव माँगिए, डिश जोड़िए या ऑर्डर कीजिए। ज़ारा हिन्दी में जवाब देगी।',
    placeholder: 'ज़ारा से पूछें, जैसे "300 के अंदर पनीर"',
    starters: [
      { title: 'बेस्टसेलर', sub: 'सबसे ज़्यादा ऑर्डर होने वाले', msg: 'यहाँ का सबसे अच्छा क्या है?' },
      { title: '₹300 में शाकाहारी', sub: 'बजट के अनुकूल', msg: '300 रुपये के अंदर शाकाहारी कुछ बताइए' },
      { title: 'कुछ तीखा', sub: 'चटपटा और मसालेदार', msg: 'कुछ तीखा सुझाइए' },
      { title: 'ग्रुप के लिए', sub: 'मिलकर खाने का प्लान', msg: 'हम 4 लोग हैं, क्या ऑर्डर करें?' },
    ],
    services: [
      { label: 'वेटर बुलाइए', msg: 'वेटर को बुला दीजिए' },
      { label: 'ऑर्डर स्टेटस', msg: 'मेरा ऑर्डर कब आएगा?' },
      { label: 'बिल चाहिए', msg: 'बिल ले आइए' },
      { label: 'कार्ट देखें', msg: 'मेरे कार्ट में क्या है?' },
    ],
    taps: [
      { label: 'तीखा', msg: 'कुछ तीखा बताइए' },
      { label: 'हल्का', msg: 'कुछ हल्का खाना है' },
      { label: 'मीठा', msg: 'कुछ मीठा चाहिए' },
      { label: 'ड्रिंक्स', msg: 'साथ में क्या पीना अच्छा रहेगा?' },
    ],
    greet: 'नमस्ते',
  },
  te: {
    title: 'ఈరోజు ఏం తినాలనుకుంటున్నారు?',
    subtitle: 'సూచనలు అడగండి, డిష్‌లు జోడించండి లేదా ఆర్డర్ చేయండి. జారా తెలుగులో జవాబిస్తుంది.',
    placeholder: 'జారాని అడగండి, ఉదా: "300 లోపు పనీర్"',
    starters: [
      { title: 'బెస్ట్‌సెల్లర్స్', sub: 'ఎక్కువగా ఆర్డర్ అయ్యేవి', msg: 'ఇక్కడ బెస్ట్ ఏమిటి?' },
      { title: '₹300 లోపు వెజ్', sub: 'బడ్జెట్‌కు తగినవి', msg: '300 రూపాయల లోపు వెజ్ ఏమైనా చెప్పండి' },
      { title: 'కారంగా ఏదైనా', sub: 'స్పైసీ రుచులు', msg: 'కారంగా ఏదైనా సూచించండి' },
      { title: 'గ్రూప్ కోసం', sub: 'అందరూ పంచుకునేలా', msg: 'మేము 4 మంది ఉన్నాం, ఏం ఆర్డర్ చేయాలి?' },
    ],
    services: [
      { label: 'వెయిటర్‌ను పిలవండి', msg: 'దయచేసి వెయిటర్‌ను పిలవండి' },
      { label: 'ఆర్డర్ స్టేటస్', msg: 'నా ఆర్డర్ ఎప్పుడు వస్తుంది?' },
      { label: 'బిల్ కావాలి', msg: 'బిల్ ఇవ్వండి' },
      { label: 'కార్ట్ చూపించు', msg: 'నా కార్ట్‌లో ఏముంది?' },
    ],
    taps: [
      { label: 'కారం', msg: 'కారంగా ఏదైనా చెప్పండి' },
      { label: 'తేలికగా', msg: 'తేలికైనది ఏదైనా కావాలి' },
      { label: 'స్వీట్', msg: 'స్వీట్ ఏదైనా కావాలి' },
      { label: 'డ్రింక్స్', msg: 'ఏ డ్రింక్ బాగుంటుంది?' },
    ],
    greet: 'నమస్కారం',
  },
  ta: {
    title: 'இன்று என்ன சாப்பிட விரும்புகிறீர்கள்?',
    subtitle: 'பரிந்துரைகள் கேளுங்கள், உணவுகளைச் சேர்க்கவும் அல்லது ஆர்டர் செய்யவும். ஜாரா தமிழில் பதில் சொல்வார்.',
    placeholder: 'ஜாராவிடம் கேளுங்கள், உதா: "300க்குள் பனீர்"',
    starters: [
      { title: 'பெஸ்ட்செல்லர்ஸ்', sub: 'அதிகம் ஆர்டர் ஆனவை', msg: 'இங்கே சிறந்தது எது?' },
      { title: '₹300க்குள் சைவம்', sub: 'பட்ஜெட்டுக்கு ஏற்றது', msg: '300 ரூபாய்க்குள் சைவ உணவு சொல்லுங்கள்' },
      { title: 'காரமாக ஏதாவது', sub: 'சுவையான காரம்', msg: 'காரமாக ஏதாவது பரிந்துரையுங்கள்' },
      { title: 'குழுவுக்காக', sub: 'பகிர்ந்து சாப்பிட', msg: 'நாங்கள் 4 பேர், என்ன ஆர்டர் செய்யலாம்?' },
    ],
    services: [
      { label: 'வெயிட்டரை அழை', msg: 'தயவுசெய்து வெயிட்டரை அழையுங்கள்' },
      { label: 'ஆர்டர் நிலை', msg: 'என் ஆர்டர் எப்போது வரும்?' },
      { label: 'பில் வேண்டும்', msg: 'பில் கொடுங்கள்' },
      { label: 'கார்ட் பார்', msg: 'என் கார்ட்டில் என்ன இருக்கிறது?' },
    ],
    taps: [
      { label: 'காரம்', msg: 'காரமாக ஏதாவது சொல்லுங்கள்' },
      { label: 'லேசானது', msg: 'லேசான உணவு வேண்டும்' },
      { label: 'இனிப்பு', msg: 'இனிப்பு ஏதாவது வேண்டும்' },
      { label: 'பானங்கள்', msg: 'என்ன பானம் நன்றாக இருக்கும்?' },
    ],
    greet: 'வணக்கம்',
  },
  kn: {
    title: 'ಇಂದು ಏನು ತಿನ್ನಲು ಇಷ್ಟಪಡುತ್ತೀರಿ?',
    subtitle: 'ಶಿಫಾರಸು ಕೇಳಿ, ತಿನಿಸು ಸೇರಿಸಿ ಅಥವಾ ಆರ್ಡರ್ ಮಾಡಿ. ಜಾರಾ ಕನ್ನಡದಲ್ಲಿ ಉತ್ತರಿಸುತ್ತಾಳೆ.',
    placeholder: 'ಜಾರಾಳನ್ನು ಕೇಳಿ, ಉದಾ: "300ರೊಳಗೆ ಪನೀರ್"',
    starters: [
      { title: 'ಬೆಸ್ಟ್‌ಸೆಲ್ಲರ್ಸ್', sub: 'ಹೆಚ್ಚು ಆರ್ಡರ್ ಆಗುವವು', msg: 'ಇಲ್ಲಿ ಉತ್ತಮವಾದದ್ದು ಯಾವುದು?' },
      { title: '₹300ರೊಳಗೆ ವೆಜ್', sub: 'ಬಜೆಟ್ ಸ್ನೇಹಿ', msg: '300 ರೂಪಾಯಿಯೊಳಗೆ ವೆಜ್ ಏನಾದರೂ ಹೇಳಿ' },
      { title: 'ಖಾರವಾಗಿ ಏನಾದರೂ', sub: 'ಮಸಾಲೆಯುಕ್ತ ರುಚಿ', msg: 'ಖಾರವಾದದ್ದು ಏನಾದರೂ ಸೂಚಿಸಿ' },
      { title: 'ಗುಂಪಿಗಾಗಿ', sub: 'ಹಂಚಿಕೊಳ್ಳಲು', msg: 'ನಾವು 4 ಜನ ಇದ್ದೇವೆ, ಏನು ಆರ್ಡರ್ ಮಾಡಬೇಕು?' },
    ],
    services: [
      { label: 'ವೇಟರ್ ಕರೆಯಿರಿ', msg: 'ದಯವಿಟ್ಟು ವೇಟರ್ ಕರೆಯಿರಿ' },
      { label: 'ಆರ್ಡರ್ ಸ್ಥಿತಿ', msg: 'ನನ್ನ ಆರ್ಡರ್ ಯಾವಾಗ ಬರುತ್ತದೆ?' },
      { label: 'ಬಿಲ್ ಬೇಕು', msg: 'ಬಿಲ್ ಕೊಡಿ' },
      { label: 'ಕಾರ್ಟ್ ತೋರಿಸಿ', msg: 'ನನ್ನ ಕಾರ್ಟ್‌ನಲ್ಲಿ ಏನಿದೆ?' },
    ],
    taps: [
      { label: 'ಖಾರ', msg: 'ಖಾರವಾಗಿ ಏನಾದರೂ ಹೇಳಿ' },
      { label: 'ಹಗುರ', msg: 'ಹಗುರವಾದದ್ದು ಬೇಕು' },
      { label: 'ಸಿಹಿ', msg: 'ಸಿಹಿ ಏನಾದರೂ ಬೇಕು' },
      { label: 'ಪಾನೀಯ', msg: 'ಯಾವ ಪಾನೀಯ ಚೆನ್ನಾಗಿರುತ್ತದೆ?' },
    ],
    greet: 'ನಮಸ್ಕಾರ',
  },
  bn: {
    title: 'আজ কী খেতে ইচ্ছে করছে?',
    subtitle: 'পরামর্শ চান, খাবার যোগ করুন বা অর্ডার দিন। জারা বাংলায় উত্তর দেবে।',
    placeholder: 'জারাকে জিজ্ঞেস করুন, যেমন "300 টাকার মধ্যে পনির"',
    starters: [
      { title: 'বেস্টসেলার', sub: 'সবচেয়ে বেশি অর্ডার হয়', msg: 'এখানে সেরা কী?' },
      { title: '₹300-এর মধ্যে নিরামিষ', sub: 'বাজেট ফ্রেন্ডলি', msg: '300 টাকার মধ্যে নিরামিষ কিছু বলুন' },
      { title: 'ঝাল কিছু', sub: 'মশলাদার স্বাদ', msg: 'ঝাল কিছু সাজেস্ট করুন' },
      { title: 'গ্রুপের জন্য', sub: 'ভাগ করে খাওয়ার', msg: 'আমরা 4 জন, কী অর্ডার করব?' },
    ],
    services: [
      { label: 'ওয়েটার ডাকুন', msg: 'দয়া করে ওয়েটার ডাকুন' },
      { label: 'অর্ডার স্ট্যাটাস', msg: 'আমার অর্ডার কখন আসবে?' },
      { label: 'বিল চাই', msg: 'বিলটা দিন' },
      { label: 'কার্ট দেখুন', msg: 'আমার কার্টে কী আছে?' },
    ],
    taps: [
      { label: 'ঝাল', msg: 'ঝাল কিছু বলুন' },
      { label: 'হালকা', msg: 'হালকা কিছু চাই' },
      { label: 'মিষ্টি', msg: 'মিষ্টি কিছু চাই' },
      { label: 'পানীয়', msg: 'কোন পানীয় ভালো হবে?' },
    ],
    greet: 'নমস্কার',
  },
  mr: {
    title: 'आज काय खायला आवडेल?',
    subtitle: 'शिफारसी विचारा, पदार्थ जोडा किंवा ऑर्डर करा. झारा मराठीत उत्तर देईल.',
    placeholder: 'झाराला विचारा, उदा. "300 च्या आत पनीर"',
    starters: [
      { title: 'बेस्टसेलर', sub: 'सर्वाधिक ऑर्डर होणारे', msg: 'इथे सगळ्यात छान काय आहे?' },
      { title: '₹300 च्या आत शाकाहारी', sub: 'बजेटमध्ये', msg: '300 रुपयांच्या आत शाकाहारी काहीतरी सांगा' },
      { title: 'काहीतरी तिखट', sub: 'झणझणीत चव', msg: 'काहीतरी तिखट सुचवा' },
      { title: 'ग्रुपसाठी', sub: 'वाटून खाण्यासाठी', msg: 'आम्ही 4 जण आहोत, काय ऑर्डर करावे?' },
    ],
    services: [
      { label: 'वेटरला बोलवा', msg: 'कृपया वेटरला बोलवा' },
      { label: 'ऑर्डर स्टेटस', msg: 'माझी ऑर्डर कधी येईल?' },
      { label: 'बिल हवे', msg: 'बिल द्या' },
      { label: 'कार्ट पहा', msg: 'माझ्या कार्टमध्ये काय आहे?' },
    ],
    taps: [
      { label: 'तिखट', msg: 'काहीतरी तिखट सांगा' },
      { label: 'हलके', msg: 'काहीतरी हलके हवे' },
      { label: 'गोड', msg: 'काहीतरी गोड हवे' },
      { label: 'पेय', msg: 'कोणते पेय छान राहील?' },
    ],
    greet: 'नमस्कार',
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
  const [langReady, setLangReady] = useState(false)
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
    if (saved && LANG_IDS.includes(saved)) setLang(saved as Lang)
    setLangReady(true)
  }, [])
  const apiLang = LANGS.find((l) => l.id === lang)?.api ?? 'english'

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
      const res = await fetch(`/api/session/${sessionId}/ai/stream?message=${encodeURIComponent(message)}&lang=${apiLang}`)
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
  }, [isBusy, sessionId, apiLang, addChatMessage, patchChatMessage, addToast, setCart, handleAction])

  useEffect(() => {
    if (isChatOpen && langReady && sessionId && chatMessages.length === 0 && !greetedRef.current) {
      greetedRef.current = true
      send(c.greet, { hidden: true })
    }
  }, [isChatOpen, langReady, sessionId, chatMessages.length, send, c.greet])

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

  // Switching language before the guest has typed anything re-greets in the new language
  const chooseLang = (l: Lang) => {
    if (l === lang) return
    setLang(l)
    localStorage.setItem('zaraLang', l)
    const guestSpoke = (chatMessages as ChatMsg[]).some((m) => m.sender === 'user')
    if (!guestSpoke && !isBusy) resetChat()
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

        <div className="zara-langbar no-scrollbar" role="tablist" aria-label="Reply language">
          <span className="zara-langbar__label">Reply in</span>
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
