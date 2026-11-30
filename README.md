# 📋 DealScribe
### *Baat pakki, hisaab saaf*

A **voice-first mobile web app** that helps informal workers (painters, electricians, plumbers, carpenters) record spoken work agreements as clear summaries that customers can confirm.

---

## 🚀 Live Demo

Open `index.html` directly in a browser — no server needed.  
Or deploy to any static host (GitHub Pages, Netlify, Vercel).

---

## 📱 Screens

| Screen | What it does |
|---|---|
| **Home** | List saved deals with status badges; big mic button to start |
| **Record** | Tap mic and speak your deal (or type as fallback) |
| **Review** | Auto-extracted fields shown as editable cards; read aloud in Hindi |
| **Share** | Customer link + WhatsApp share button + QR code |
| **Customer View** | Customer opens the link, hears the deal, confirms or requests changes |
| **Timeline** | Full history: transcript → confirmations → amendments → payments |

---

## 🎙️ Core Features

### Voice Input
- Uses **Web Speech API** (`hi-IN` locale)
- Speech service is in `js/speech.js` — swap the `SpeechService` adapter for BHASHINI or any other Indian-language API
- Text box fallback always available

### Hindi/Hinglish Parsing (`js/parser.js`)
Understands:
- **Money**: `dhai hazaar` = 2500, `sawa do hazaar` = 2250, `aath hazaar` = 8000, `teen lakh` = 300000
- **Dates**: `kal` = tomorrow, `parso` = day after tomorrow, `agle Somvar` = next Monday
- **Self-corrections**: `"nahi, 15000 total"` → uses 15000
- Balance = Total − Advance (auto-calculated)

### Sample Test Sentences (preloaded chips)
1. `"Sharma ji ke ghar painting karni hai. Total 8000 tay hua hai. 2000 advance mila hai. Kaam Monday se shuru hoga."`
2. `"Verma sahab ka bijli ka kaam, dhai hazaar mein tay hua, 500 advance mila, kal se shuru."`
3. `"Gupta ji ki almari banani hai, 12000 total, nahi 15000 total, 5000 advance, agle Somvar se."`

### Deal Lifecycle
```
Speak → Review → Confirm (Worker) → Share → Customer Confirms → Done ✅
```
Any party can request changes → status becomes "Changed" → new confirmation needed.

### Payments
- "Payment mili" button reduces balance and logs a payment event
- UPI-style QR placeholder shown for remaining balance

### Amendments
- "Naya kaam jodo" button adds an amendment with extra amount

---

## 📁 File Structure

```
dealscribe/
├── index.html          # All screens (SPA, no framework)
├── css/
│   └── style.css       # Mobile-first, high contrast, warm palette
├── js/
│   ├── storage.js      # localStorage CRUD wrapper
│   ├── parser.js       # Hindi/Hinglish rule-based parser
│   ├── speech.js       # Speech service (Web Speech API adapter)
│   ├── qr.js           # QR code canvas renderer
│   └── app.js          # Main app controller & screen router
└── README.md
```

---

## 🎨 Design Principles
- **Large buttons**, high contrast, warm orange/green palette
- Icons next to every label for low-literacy users
- Simple Hindi + English hybrid labels
- Works fully offline (localStorage, no backend)

---

## 🔒 Privacy
- **No login, no server, no data upload**
- All deals stored in browser `localStorage`
- "Delete this record" available on every deal

---

## 📌 Disclaimer
> *This is a record of what both sides confirmed, not legal proof.*  
> यह सिर्फ़ एक सहमति का रिकॉर्ड है, कोई क़ानूनी दस्तावेज़ नहीं।

---

## 🛠️ Hackathon Notes

- Zero external dependencies (no npm, no bundler)
- Swappable speech adapter in `js/speech.js` → `SpeechService` object
- Parser can be extended with more Hindi number forms and regional dialects
- Customer link uses URL params + hash routing — works on GitHub Pages
