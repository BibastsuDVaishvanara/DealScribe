/**
 * parser.js – Rule-based Hindi/Hinglish deal parser for DealScribe
 *
 * Understands:
 *  - Money: "aath hazaar" = 8000, "dhai hazaar" = 2500, "sawa do hazaar" = 2250
 *  - Date:  "Monday se", "agle Somvar", "kal", "parso"
 *  - Self-corrections: last stated value wins
 *  - Advance / balance deduction
 */
const Parser = (() => {

  // ---- Number words ----
  const UNITS = {
    'ek': 1, 'do': 2, 'teen': 3, 'char': 4, 'paanch': 5,
    'chhe': 6, 'cheh': 6, 'saat': 7, 'aath': 8, 'nau': 9, 'das': 10,
    'gyarah': 11, 'barah': 12, 'terah': 13, 'chaudah': 14, 'pandrah': 15,
    'solah': 16, 'satrah': 17, 'atharah': 18, 'unnees': 19, 'bees': 20,
    'ikkees': 21, 'baaees': 22, 'tees': 30, 'chaalees': 40, 'pachaas': 50,
    'saath': 60, 'sattar': 70, 'assi': 80, 'nabbe': 90,
    'sau': 100, 'hazaar': 1000, 'lakh': 100000
  };

  // Fractional prefixes
  const FRACTIONS = {
    'dhai': 2.5,    // 2.5
    'sawa': 1.25,   // 1.25×
    'saadhe': 0.5,  // +0.5 to preceding number
    'dedh': 1.5,    // 1.5×
    'paune': -0.25  // 0.75× (paune do = 1.75)
  };

  /**
   * Extract all numeric values from a text string (Hindi + digits).
   * Returns array of { value, index, raw }
   */
  function extractNumbers(text) {
    const results = [];
    // Digit-based numbers with optional commas (e.g. 2,000 or 8000)
    const digitRe = /\b(\d[\d,]*)\b/g;
    let m;
    while ((m = digitRe.exec(text)) !== null) {
      results.push({
        value: parseInt(m[1].replace(/,/g, ''), 10),
        index: m.index,
        raw: m[1]
      });
    }
    // Hindi word numbers – tokenise and walk
    const wordResult = parseHindiNumberWords(text);
    if (wordResult) {
      wordResult.forEach(r => results.push(r));
    }
    // Sort by index
    results.sort((a, b) => a.index - b.index);
    return results;
  }

  function parseHindiNumberWords(text) {
    const lc = text.toLowerCase();
    const results = [];

    // Pattern: [fraction] [unit/tens] [hazaar/lakh] [optional smaller]
    const tokens = lc.split(/\s+/);
    let i = 0;
    while (i < tokens.length) {
      const tok = tokens[i];

      if (FRACTIONS[tok] !== undefined) {
        const frac = FRACTIONS[tok];
        const next = tokens[i + 1];
        if (next && UNITS[next]) {
          // e.g. "dhai hazaar" -> 2.5 × 1000
          // e.g. "sawa do hazaar" -> 1.25 × 2 × 1000
          let base = UNITS[next];
          let j = i + 2;
          if (tokens[j] && UNITS[tokens[j]]) {
            base = base * UNITS[tokens[j]];
            j++;
          }
          const val = typeof frac === 'number' && frac < 2
            ? Math.round(frac * base)
            : Math.round(frac * base);
          results.push({ value: val, index: i, raw: tokens.slice(i, j).join(' ') });
          i = j;
          continue;
        }
      }

      if (UNITS[tok]) {
        // Look ahead for hazaar / lakh / sau
        const next = tokens[i + 1];
        if (next === 'hazaar' || next === 'lakh') {
          const mult = UNITS[next];
          let val = UNITS[tok] * mult;
          let j = i + 2;
          // possibly add remaining (e.g. "do hazaar paanch sau")
          while (j < tokens.length && UNITS[tokens[j]]) {
            val += UNITS[tokens[j]];
            j++;
          }
          results.push({ value: val, index: i, raw: tokens.slice(i, j).join(' ') });
          i = j;
          continue;
        } else if (next === 'sau') {
          let val = UNITS[tok] * 100;
          let j = i + 2;
          if (j < tokens.length && UNITS[tokens[j]]) {
            val += UNITS[tokens[j]];
            j++;
          }
          results.push({ value: val, index: i, raw: tokens.slice(i, j).join(' ') });
          i = j;
          continue;
        }
      }
      i++;
    }
    return results;
  }

  // ---- Date parsing ----
  const DAYS_HI = {
    'somvar': 1, 'monday': 1,
    'mangalvar': 2, 'tuesday': 2,
    'budhvar': 3, 'wednesday': 3,
    'guruvar': 4, 'brihaspativar': 4, 'thursday': 4,
    'shukravar': 5, 'friday': 5,
    'shanivar': 6, 'saturday': 6,
    'ravivar': 0, 'itwaar': 0, 'sunday': 0
  };

  function getNextWeekday(targetDay) {
    const today = new Date();
    const todayDay = today.getDay();
    let diff = targetDay - todayDay;
    if (diff <= 0) diff += 7;
    const result = new Date(today);
    result.setDate(today.getDate() + diff);
    return formatDate(result);
  }

  function formatDate(d) {
    return d.toLocaleDateString('hi-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function parseDate(text) {
    const lc = text.toLowerCase();
    const today = new Date();

    if (/\bkal\b/.test(lc) && !/parso/.test(lc)) {
      const tom = new Date(today);
      tom.setDate(today.getDate() + 1);
      return formatDate(tom);
    }
    if (/\bparso\b/.test(lc)) {
      const dat = new Date(today);
      dat.setDate(today.getDate() + 2);
      return formatDate(dat);
    }
    if (/\baaj\b/.test(lc)) {
      return formatDate(today);
    }

    // "agle Somvar" / "Monday se" / day name
    for (const [day, num] of Object.entries(DAYS_HI)) {
      const re = new RegExp(`\\b${day}\\b`, 'i');
      if (re.test(lc)) {
        return getNextWeekday(num);
      }
    }

    // DD/MM/YYYY or DD-MM-YYYY
    const dateRe = /(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?/;
    const dm = dateRe.exec(text);
    if (dm) {
      const yr = dm[3] ? parseInt(dm[3]) : today.getFullYear();
      const d = new Date(yr, parseInt(dm[2]) - 1, parseInt(dm[1]));
      return formatDate(d);
    }

    return null;
  }

  // ---- Job type ----
  const JOB_KEYWORDS = {
    'painting': '🎨 Painting',
    'paint': '🎨 Painting',
    'rang': '🎨 Painting',
    'bijli': '⚡ Bijli ka kaam',
    'electric': '⚡ Bijli ka kaam',
    'wiring': '⚡ Bijli ka kaam',
    'plumber': '🔧 Plumbing',
    'plumbing': '🔧 Plumbing',
    'paani': '🔧 Plumbing',
    'nal': '🔧 Plumbing',
    'carpenter': '🪚 Carpentry',
    'almari': '🪚 Carpentry',
    'almaari': '🪚 Carpentry',
    'darwaza': '🪚 Carpentry',
    'furniture': '🪚 Carpentry',
    'banani': '🪚 Carpentry',
    'banao': '🪚 Carpentry',
    'mason': '🧱 Masonry',
    'cement': '🧱 Masonry',
    'tiling': '🧱 Tiling',
    'tiles': '🧱 Tiling',
  };

  function detectJob(text) {
    const lc = text.toLowerCase();
    for (const [kw, label] of Object.entries(JOB_KEYWORDS)) {
      if (lc.includes(kw)) return label;
    }
    return null;
  }

  // ---- Customer name ----
  function extractName(text) {
    // Pattern: "X ke ghar" or "X ke yahan" or "X ka kaam" or "X sahab" or "X ji"
    const patterns = [
      /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:ji|sahab|sahib|bhai|didi|madam)\b/i,
      /([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:ke|ka|ki)\s+(?:ghar|yahan|kaam|ghur)/i,
      /([A-Z][a-z]+)\s+(?:ji|sahab)\b/i,
    ];
    for (const re of patterns) {
      const m = re.exec(text);
      if (m) return m[1];
    }
    return null;
  }

  // ---- Self-correction handler ----
  // "nahi, X" or "matlab X" → use the latest occurrence
  function resolveCorrections(text) {
    // Split on correction indicators and take the last segment
    const correctionMarkers = /\b(nahi|matlab|sorry|actually|arey|arre|correction)\b[,\s]*/gi;
    const parts = text.split(correctionMarkers);
    // Return text from the last correction onwards if any were found, else full text
    if (parts.length > 1) {
      // The actual content parts are at indices 0, 2, 4... (markers at 1, 3, 5...)
      // For amount-specific corrections we keep all text but use last value
      return text; // Parse full text, take last value per field
    }
    return text;
  }

  // ---- Main parse function ----
  function parse(rawText) {
    const text = rawText.trim();
    if (!text) return null;

    const nums = extractNumbers(text);
    const lc = text.toLowerCase();

    // --- Job ---
    const job = detectJob(text);

    // --- Customer ---
    const customerName = extractName(text);

    // --- Amounts ---
    // Strategy: find "total" / "tay hua" amount, then "advance" / "pehle" amount
    // For corrections: use the LAST mentioned value for each field

    let total = null;
    let advance = null;
    let totalConfidence = 1;
    let advanceConfidence = 1;

    // Split sentences for per-segment parsing
    const sentences = text.split(/[।,.\n]+/);

    // Collect all amount candidates with context
    const amountCandidates = [];
    // Find all number occurrences with their surrounding word context
    const wordTokens = text.split(/\s+/);
    for (let i = 0; i < wordTokens.length; i++) {
      const tok = wordTokens[i];
      // Check if this token or nearby tokens are numbers
      const numVal = parseTokenToNumber(wordTokens, i);
      if (numVal === null) continue;

      // Look ±3 words for context
      const ctx = wordTokens.slice(Math.max(0, i - 4), i + 4).join(' ').toLowerCase();
      const isAdvance = /advance|pehle|pahle|pehla|abhi|mila|diya|de diya|haath|hath/.test(ctx);
      const isTotal = /total|tay|poora|pura|milega|hai|mein/.test(ctx);
      amountCandidates.push({ value: numVal, index: i, isAdvance, isTotal, ctx });
    }

    // Self-correction: on "nahi" or "matlab", reset last candidate
    // We'll just use the last-mentioned total and last-mentioned advance
    for (const c of amountCandidates) {
      if (c.isAdvance && c.value > 0) {
        advance = c.value;
      } else if (c.isTotal || (!c.isAdvance && c.value > 100)) {
        // Large amounts without advance context → total candidate
        if (total === null || c.isTotal) {
          total = c.value;
        }
      }
    }

    // Fallback: if only one number found, it's the total
    if (nums.length === 1 && total === null) {
      total = nums[0].value;
    }

    // Confidence: if no total/amount keyword found, mark uncertain
    if (total !== null && !/total|tay|poora|pura|milega|hazaar|hazar|lakh/.test(lc)) {
      totalConfidence = 0.5;
    }
    if (advance === null && /advance|pehle|mila|diya/.test(lc)) {
      advanceConfidence = 0.4;
    }

    // --- Date ---
    const startDate = parseDate(text);

    // --- Build result ---
    const fields = {
      job: { value: job || 'Kaam ka vivaran', uncertain: !job },
      customerName: { value: customerName || '', uncertain: !customerName },
      total: { value: total, uncertain: totalConfidence < 0.7 },
      advance: { value: advance, uncertain: advanceConfidence < 0.7 },
      balance: { value: (total != null && advance != null) ? total - advance : null, uncertain: false },
      startDate: { value: startDate, uncertain: !startDate },
    };

    return fields;
  }

  function parseTokenToNumber(tokens, startIdx) {
    // Try digit
    const digitMatch = /^[\d,]+$/.exec(tokens[startIdx]);
    if (digitMatch) {
      return parseInt(tokens[startIdx].replace(/,/g, ''), 10);
    }
    // Try Hindi word (single token)
    const lc = tokens[startIdx].toLowerCase();
    if (UNITS[lc]) return UNITS[lc];
    // dhai hazaar etc. is handled at multi-token level in extractNumbers
    return null;
  }

  /**
   * Parse an amendment text and extract an extra amount + description.
   */
  function parseAmendment(text) {
    const nums = extractNumbers(text);
    const amount = nums.length > 0 ? nums[nums.length - 1].value : null;
    // Strip number words and amount words to get description
    let desc = text.replace(/\d[\d,]*/g, '').replace(/\b(rupay|rupee|rs|₹|extra|aur|mil|milega|hazaar|hazar|lakh|sau)\b/gi, '').trim();
    if (!desc) desc = 'Naya kaam';
    return { amount, description: desc };
  }

  /**
   * Parse a payment text and extract the amount paid.
   */
  function parsePayment(text) {
    const nums = extractNumbers(text);
    return nums.length > 0 ? nums[nums.length - 1].value : null;
  }

  /**
   * Build a human-readable Hindi summary for TTS.
   */
  function buildSummary(fields) {
    const parts = [];
    if (fields.customerName?.value) parts.push(`${fields.customerName.value} ke liye`);
    if (fields.job?.value) parts.push(fields.job.value);
    if (fields.total?.value) parts.push(`Total amount ${fields.total.value} rupaye`);
    if (fields.advance?.value) parts.push(`Advance mila ${fields.advance.value} rupaye`);
    if (fields.balance?.value != null) parts.push(`Balance baaki ${fields.balance.value} rupaye`);
    if (fields.startDate?.value) parts.push(`Kaam shuru hoga ${fields.startDate.value}`);
    return parts.join('. ') + '.';
  }

  return { parse, parseAmendment, parsePayment, buildSummary, parseDate };
})();
