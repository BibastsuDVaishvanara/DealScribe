/**
 * app.js – Main application controller for DealScribe
 * Handles all screen transitions, deal lifecycle, rendering, and user interactions.
 */
const App = (() => {

  // ---- State ----
  let currentDealId = null;   // ID of the deal being worked on
  let customerViewDealId = null; // for customer screen (from URL param or preview)
  let toastTimer = null;

  // Sample texts (synced with speech.js)
  const SAMPLES = [
    'Sharma ji ke ghar painting karni hai. Total 8000 tay hua hai. 2000 advance mila hai. Kaam Monday se shuru hoga.',
    'Verma sahab ka bijli ka kaam, dhai hazaar mein tay hua, 500 advance mila, kal se shuru.',
    'Gupta ji ki almari banani hai, 12000 total, nahi 15000 total, 5000 advance, agle Somvar se.'
  ];

  // Field metadata
  const FIELD_META = {
    job:          { label: '💼 Kaam ka prakar', placeholder: 'jaise: Painting, Bijli, Plumbing' },
    customerName: { label: '👤 Customer ka naam', placeholder: 'jaise: Sharma ji' },
    total:        { label: '💰 Total amount (₹)', placeholder: 'jaise: 8000' },
    advance:      { label: '🤝 Advance mila (₹)', placeholder: 'jaise: 2000' },
    balance:      { label: '📊 Balance baaki (₹)', placeholder: 'auto-calculated' },
    startDate:    { label: '📅 Kaam shuru hoga', placeholder: 'jaise: Monday' },
  };

  // ---- Screen management ----
  function goTo(screenName) {
    Speech.stopSpeaking();
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const target = document.getElementById('screen-' + screenName);
    if (target) {
      target.classList.add('active');
      window.scrollTo(0, 0);
    }

    // Per-screen setup
    if (screenName === 'home') renderHome();
    if (screenName === 'record') setupRecord();
    if (screenName === 'review') renderReview();
    if (screenName === 'share') renderShare();
    if (screenName === 'customer') renderCustomer(customerViewDealId || currentDealId);
    if (screenName === 'timeline') renderTimeline(currentDealId);
  }

  // ---- HOME ----
  function renderHome() {
    const deals = Storage.getAll();
    const list = document.getElementById('deals-list');
    const empty = document.getElementById('no-deals');

    if (deals.length === 0) {
      list.innerHTML = '';
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';

    list.innerHTML = deals.map(deal => {
      const fields = deal.fields || {};
      const job = fields.job?.value || 'Deal';
      const name = fields.customerName?.value || '';
      const total = fields.total?.value;
      const status = deal.status || 'draft';
      const badge = statusBadge(status);
      const date = new Date(deal.createdAt).toLocaleDateString('hi-IN', { day: 'numeric', month: 'short' });

      return `
        <div class="deal-card status-${status}" role="button" tabindex="0">
          <div class="deal-card-top">
            <div>
              <div class="deal-job">${escHtml(job)}</div>
              <div class="deal-meta">
                ${name ? escHtml(name) + ' · ' : ''}
                ${total ? '₹' + total.toLocaleString('en-IN') : ''}
                ${total && name ? '' : ''} · ${date}
              </div>
            </div>
            ${badge}
          </div>
          <div class="deal-actions">
            <button class="btn-link" onclick="App.openDeal('${deal.id}')">📋 Khullo</button>
            <button class="btn-link" onclick="App.openTimeline('${deal.id}')">📜 Itihaas</button>
            <button class="btn-link" style="color:var(--danger)" onclick="App.confirmDelete('${deal.id}')">🗑️ Mitao</button>
          </div>
        </div>`;
    }).join('');
  }

  function statusBadge(status) {
    const map = {
      draft: '<span class="badge badge-draft">📝 Draft</span>',
      waiting: '<span class="badge badge-waiting">⏳ Customer ka intezaar</span>',
      confirmed: '<span class="badge badge-confirmed">✅ Confirmed</span>',
      changed: '<span class="badge badge-changed">🔄 Changed</span>',
    };
    return map[status] || map.draft;
  }

  function openDeal(id) {
    currentDealId = id;
    const deal = Storage.getDeal(id);
    if (!deal) return;
    goTo('review');
  }

  function openTimeline(id) {
    currentDealId = id;
    goTo('timeline');
  }

  function confirmDelete(id) {
    if (confirm('Kya aap sach mein yeh deal mitana chahte hain?')) {
      Storage.deleteDeal(id);
      showToast('🗑️ Deal mit gayi');
      renderHome();
    }
  }

  // ---- RECORD ----
  function setupRecord() {
    // Start fresh for a new deal; if editing existing, load its transcript
    document.getElementById('fallback-text').value = '';
    document.getElementById('live-transcript').textContent = '';
    document.getElementById('live-transcript-box').style.display = 'none';
    document.getElementById('status-text').textContent = 'Mic dabao aur apni deal bolo';
    document.getElementById('btn-mic').classList.remove('recording');
    document.getElementById('mic-icon').textContent = '🎙️';
    document.getElementById('mic-label').textContent = 'Mic shuru karo';

    if (currentDealId) {
      const deal = Storage.getDeal(currentDealId);
      if (deal?.transcript) {
        document.getElementById('fallback-text').value = deal.transcript;
      }
    }
  }

  function processTranscript() {
    const text = document.getElementById('fallback-text').value.trim() ||
                 document.getElementById('live-transcript').textContent.trim();

    if (!text) {
      showToast('⚠️ Pehle kuch bolo ya likho!');
      return;
    }

    const fields = Parser.parse(text);
    if (!fields) {
      showToast('⚠️ Samajh nahi aaya, dobara koshish karo');
      return;
    }

    // Create or update deal
    if (!currentDealId) {
      currentDealId = Storage.createId();
    }

    const existing = Storage.getDeal(currentDealId) || {};
    const now = new Date().toISOString();

    const deal = {
      id: currentDealId,
      status: existing.status || 'draft',
      transcript: text,
      fields,
      createdAt: existing.createdAt || now,
      updatedAt: now,
      timeline: existing.timeline || [],
    };

    // Add transcript event if first time
    if (!deal.timeline.find(e => e.type === 'transcript')) {
      deal.timeline.push({
        type: 'transcript',
        label: '🎙️ Deal record ki',
        detail: text,
        time: now
      });
    }

    Storage.saveDeal(deal);
    goTo('review');
  }

  // ---- REVIEW ----
  function renderReview() {
    const deal = Storage.getDeal(currentDealId);
    if (!deal) { goTo('home'); return; }
    const fields = deal.fields;
    const container = document.getElementById('review-fields');

    container.innerHTML = Object.entries(FIELD_META).map(([key, meta]) => {
      const f = fields[key] || {};
      let valueStr = '';
      if (key === 'total' || key === 'advance' || key === 'balance') {
        valueStr = f.value != null ? '₹' + Number(f.value).toLocaleString('en-IN') : '—';
      } else {
        valueStr = f.value || '—';
      }

      const uncertainClass = f.uncertain ? ' uncertain' : '';
      const uncertainLabel = f.uncertain
        ? `<div class="uncertain-label">⚠️ Kya yeh sahi hai?</div>` : '';

      const isEditable = key !== 'balance';
      const valueHtml = isEditable
        ? `<input type="text" id="field-${key}" value="${escHtml(String(f.value ?? ''))}"
              onchange="App.updateField('${key}', this.value)"
              placeholder="${escHtml(meta.placeholder)}" />`
        : `<span class="${key === 'balance' ? 'balance' : ''}">${escHtml(valueStr)}</span>`;

      return `
        <div class="field-card${uncertainClass}" id="card-${key}">
          <div class="field-label">${meta.label}</div>
          <div class="field-value">${valueHtml}</div>
          ${uncertainLabel}
        </div>`;
    }).join('');
  }

  function updateField(key, rawValue) {
    const deal = Storage.getDeal(currentDealId);
    if (!deal) return;

    const fields = deal.fields;
    if (key === 'total' || key === 'advance') {
      const num = parseFloat(rawValue.replace(/[₹,]/g, ''));
      fields[key] = { value: isNaN(num) ? null : num, uncertain: false };
    } else {
      fields[key] = { value: rawValue, uncertain: false };
    }

    // Recalculate balance
    if (fields.total?.value != null && fields.advance?.value != null) {
      fields.balance = { value: fields.total.value - fields.advance.value, uncertain: false };
    }

    deal.fields = fields;
    Storage.saveDeal(deal);
    // Re-render balance field only
    renderBalanceField(fields);
  }

  function renderBalanceField(fields) {
    const balCard = document.getElementById('card-balance');
    if (!balCard) return;
    const val = fields.balance?.value;
    balCard.querySelector('.field-value').innerHTML =
      `<span class="balance">${val != null ? '₹' + Number(val).toLocaleString('en-IN') : '—'}</span>`;
  }

  function readAloud() {
    const deal = Storage.getDeal(currentDealId);
    if (!deal) return;
    const summary = Parser.buildSummary(deal.fields);
    Speech.speak(summary);
  }

  function addAmendment() {
    const text = document.getElementById('amendment-text').value.trim();
    if (!text) { showToast('⚠️ Pehle amendment likho'); return; }

    const { amount, description } = Parser.parseAmendment(text);
    const deal = Storage.getDeal(currentDealId);
    if (!deal) return;

    const fields = deal.fields;
    if (amount && fields.total?.value != null) {
      fields.total.value += amount;
    }
    if (fields.total?.value != null && fields.advance?.value != null) {
      fields.balance.value = fields.total.value - fields.advance.value;
    }

    const changeNum = (deal.timeline.filter(e => e.type === 'amendment').length) + 1;
    deal.timeline.push({
      type: 'amendment',
      label: `🔄 Change #${changeNum}: ${description}`,
      detail: `+₹${amount || 0} – ${text}`,
      time: new Date().toISOString()
    });

    deal.status = 'changed';
    deal.fields = fields;
    deal.updatedAt = new Date().toISOString();
    Storage.saveDeal(deal);

    document.getElementById('amendment-text').value = '';
    showToast('✅ Amendment joda gaya!');
    renderReview();
  }

  function addPayment() {
    const text = document.getElementById('payment-text').value.trim();
    if (!text) { showToast('⚠️ Payment amount likho'); return; }

    const amount = Parser.parsePayment(text);
    if (!amount) { showToast('⚠️ Amount samajh nahi aaya'); return; }

    const deal = Storage.getDeal(currentDealId);
    if (!deal) return;

    const fields = deal.fields;
    if (fields.balance?.value != null) {
      fields.balance.value = Math.max(0, fields.balance.value - amount);
    }
    if (fields.advance?.value != null) {
      fields.advance.value += amount;
    }

    deal.timeline.push({
      type: 'payment',
      label: `💰 Payment mili: ₹${amount.toLocaleString('en-IN')}`,
      detail: text,
      time: new Date().toISOString()
    });

    deal.fields = fields;
    deal.updatedAt = new Date().toISOString();
    Storage.saveDeal(deal);

    document.getElementById('payment-text').value = '';
    showToast('✅ Payment record hua!');
    renderReview();
  }

  function correctDeal() {
    // Go back to record screen to re-speak
    goTo('record');
  }

  function confirmDeal() {
    const deal = Storage.getDeal(currentDealId);
    if (!deal) return;

    // Collect any edits from input fields
    Object.keys(FIELD_META).forEach(key => {
      const input = document.getElementById('field-' + key);
      if (input) updateField(key, input.value);
    });

    const now = new Date().toISOString();
    deal.status = 'waiting';
    deal.workerConfirmedAt = now;
    deal.timeline.push({
      type: 'worker-confirmed',
      label: '✅ Worker ne confirm kiya',
      detail: Parser.buildSummary(deal.fields),
      time: now
    });
    Storage.saveDeal(deal);
    goTo('share');
  }

  // ---- SHARE ----
  function renderShare() {
    const deal = Storage.getDeal(currentDealId);
    if (!deal) return;

    // Build customer URL using hash param (works with file:// and hosted)
    const base = window.location.href.split('?')[0].split('#')[0];
    const url = base + '?deal=' + currentDealId + '#customer';
    document.getElementById('customer-link').value = url;

    // Draw QR
    QR.draw('qr-canvas', url);
  }

  function copyLink() {
    const link = document.getElementById('customer-link').value;
    navigator.clipboard.writeText(link).then(() => {
      showToast('📋 Link copy ho gaya!');
    }).catch(() => {
      // fallback
      document.getElementById('customer-link').select();
      document.execCommand('copy');
      showToast('📋 Link copy ho gaya!');
    });
  }

  function shareWhatsapp() {
    const deal = Storage.getDeal(currentDealId);
    if (!deal) return;
    const fields = deal.fields;
    const link = document.getElementById('customer-link').value;

    const lines = [
      '📋 *DealScribe – Deal ki jaankaari*',
      '',
      '💼 Kaam: ' + (fields.job?.value || '—'),
      '💰 Total: ₹' + (fields.total?.value?.toLocaleString('en-IN') || '—'),
      '🤝 Advance: ₹' + (fields.advance?.value?.toLocaleString('en-IN') || '—'),
      '📊 Balance: ₹' + (fields.balance?.value?.toLocaleString('en-IN') || '—'),
      '📅 Shuru: ' + (fields.startDate?.value || '—'),
      '',
      '🔗 Confirm karne ke liye yeh link khullo:',
      link,
      '',
      '_Yeh sirf ek sahmati ka record hai, koi kanuni dastavez nahi._',
      '_Baat pakki, hisaab saaf – DealScribe_'
    ];

    const text = lines.join('\n');
    const waUrl = 'https://wa.me/?text=' + encodeURIComponent(text);
    window.open(waUrl, '_blank');
  }

  function openCustomerView() {
    customerViewDealId = currentDealId;
    goTo('customer');
  }

  // ---- CUSTOMER VIEW ----
  function renderCustomer(dealId) {
    const deal = Storage.getDeal(dealId);
    if (!deal) {
      document.getElementById('customer-fields').innerHTML =
        '<p style="text-align:center;color:var(--danger);padding:2rem">Deal nahi mili. Link check karo.</p>';
      return;
    }

    customerViewDealId = dealId;
    const fields = deal.fields;

    // Title
    document.getElementById('customer-title').textContent =
      (fields.job?.value || 'Deal') + (fields.customerName?.value ? ' – ' + fields.customerName.value : '');

    const container = document.getElementById('customer-fields');
    container.innerHTML = Object.entries(FIELD_META).map(([key, meta]) => {
      const f = fields[key] || {};
      let valueStr = '';
      if (key === 'total' || key === 'advance' || key === 'balance') {
        valueStr = f.value != null ? '₹' + Number(f.value).toLocaleString('en-IN') : '—';
      } else {
        valueStr = f.value || '—';
      }
      return `
        <div class="field-card">
          <div class="field-label">${meta.label}</div>
          <div class="field-value">${escHtml(valueStr)}</div>
        </div>`;
    }).join('');

    // If already confirmed, show banner and hide action buttons
    if (deal.status === 'confirmed') {
      document.getElementById('customer-confirmed-banner').style.display = 'flex';
      document.getElementById('customer-actions').style.display = 'none';
    } else {
      document.getElementById('customer-confirmed-banner').style.display = 'none';
      document.getElementById('customer-actions').style.display = 'flex';
    }

    // Auto-read aloud
    setTimeout(() => {
      const summary = Parser.buildSummary(fields);
      Speech.speak(summary);
    }, 800);
  }

  function customerReadAloud() {
    const deal = Storage.getDeal(customerViewDealId || currentDealId);
    if (!deal) return;
    Speech.speak(Parser.buildSummary(deal.fields));
  }

  function customerConfirm() {
    const dealId = customerViewDealId || currentDealId;
    const deal = Storage.getDeal(dealId);
    if (!deal) return;

    const now = new Date().toISOString();
    deal.status = 'confirmed';
    deal.customerConfirmedAt = now;
    deal.timeline.push({
      type: 'customer-confirmed',
      label: '✅ Customer ne confirm kiya',
      detail: 'Customer ne deal confirm kar di. ' + new Date(now).toLocaleString('hi-IN'),
      time: now
    });
    Storage.saveDeal(deal);

    document.getElementById('customer-confirmed-banner').style.display = 'flex';
    document.getElementById('customer-actions').style.display = 'none';
    showToast('🎉 Deal confirm ho gayi!');
    Speech.speak('Deal confirm ho gayi. Dhanyavaad!');
  }

  function customerReject() {
    const dealId = customerViewDealId || currentDealId;
    const deal = Storage.getDeal(dealId);
    if (!deal) return;

    const now = new Date().toISOString();
    deal.status = 'changed';
    deal.timeline.push({
      type: 'customer-rejected',
      label: '❌ Customer ne badlav maanga',
      detail: 'Customer ko kuch aur badalna tha.',
      time: now
    });
    Storage.saveDeal(deal);
    showToast('📝 Badlav note kar liya. Worker se baat karo.');
    Speech.speak('Theek hai. Worker se baat karo aur deal badlo.');
  }

  // ---- TIMELINE ----
  function renderTimeline(dealId) {
    const deal = Storage.getDeal(dealId);
    if (!deal) { goTo('home'); return; }

    const container = document.getElementById('timeline-content');
    const events = deal.timeline || [];

    if (events.length === 0) {
      container.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:2rem">Abhi koi itihaas nahi hai.</p>';
      return;
    }

    const dotClass = {
      'transcript': '',
      'worker-confirmed': 'dot-confirmed',
      'customer-confirmed': 'dot-confirmed',
      'customer-rejected': 'dot-rejected',
      'amendment': 'dot-amendment',
      'payment': 'dot-payment',
    };

    container.innerHTML = events.map((ev, idx) => {
      const dc = dotClass[ev.type] || '';
      const timeStr = new Date(ev.time).toLocaleString('hi-IN', {
        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
      });
      const connector = idx < events.length - 1
        ? '<div class="timeline-connector"></div>' : '';
      return `
        <div class="timeline-event">
          <div class="timeline-dot ${dc}">${ev.label.charAt(0)}</div>
          <div class="timeline-body">
            <div class="timeline-title">${escHtml(ev.label)}</div>
            <div class="timeline-time">🕐 ${timeStr}</div>
            ${ev.detail ? `<div class="timeline-detail">${escHtml(ev.detail)}</div>` : ''}
          </div>
        </div>
        ${connector}`;
    }).join('');
  }

  function deleteDeal() {
    if (confirm('Kya aap sach mein yeh deal mitana chahte hain? Yeh wapas nahi aayegi.')) {
      Storage.deleteDeal(currentDealId);
      currentDealId = null;
      showToast('🗑️ Deal mit gayi');
      goTo('home');
    }
  }

  // ---- Utility ----
  function showToast(msg) {
    let toast = document.getElementById('ds-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'ds-toast';
      toast.className = 'toast';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---- URL param routing (for customer link) ----
  function routeFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash;
    const dealParam = params.get('deal');

    if (dealParam && hash === '#customer') {
      customerViewDealId = dealParam;
      currentDealId = dealParam;
      goTo('customer');
      return;
    }

    goTo('home');
  }

  // ---- Init ----
  function init() {
    // Check for mic support and show note if not
    if (!Speech.isSupported()) {
      console.warn('Web Speech API not supported. Text fallback will be used.');
    }
    routeFromUrl();
  }

  // Start on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    goTo,
    openDeal,
    openTimeline,
    confirmDelete,
    processTranscript,
    updateField,
    readAloud,
    addAmendment,
    addPayment,
    correctDeal,
    confirmDeal,
    copyLink,
    shareWhatsapp,
    openCustomerView,
    customerReadAloud,
    customerConfirm,
    customerReject,
    deleteDeal,
    showToast,
  };
})();
