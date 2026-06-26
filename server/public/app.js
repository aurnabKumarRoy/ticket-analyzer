(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const els = {
    form: $('#investigate-form'),
    complaint: $('#complaint'),
    history: $('#history'),
    ticketId: $('#ticket-id'),
    channel: $('#channel'),
    userType: $('#user-type'),
    submit: $('#submit-btn'),
    sample: $('#sample-btn'),
    clear: $('#clear-btn'),
    resultCard: $('#result-card'),
    resultMeta: $('#result-meta'),
    resultGrid: $('#result-grid'),
    resultReply: $('#result-reply'),
    resultRaw: $('#result-raw'),
    health: $('#health-status'),
    loading: $('#loading-indicator'),
    charCount: $('#char-count'),
    copyBtn: $('#copy-btn'),
    toast: $('#toast'),
    panelOutput: document.querySelector('.panel-output'),
    emptyState: $('#output-empty')
  };

  const setHealth = (text, state) => {
    els.health.classList.remove('ok', 'err');
    if (state) els.health.classList.add(state);
    els.health.querySelector('.text').textContent = text;
  };

  const checkHealth = async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const llm = json?.data?.llm?.configured;
      setHealth(llm ? 'LLM ready' : 'Heuristic mode', 'ok');
    } catch {
      setHealth('Unreachable', 'err');
    }
  };

  const severityClass = (s) => {
    switch (s) {
      case 'critical': return 'critical';
      case 'high': return 'danger';
      case 'medium': return 'warn';
      case 'low': return 'success';
      default: return 'gray';
    }
  };

  const verdictClass = (v) => {
    switch (v) {
      case 'consistent': return 'success';
      case 'inconsistent': return 'warn';
      case 'insufficient_data': return 'gray';
      default: return 'gray';
    }
  };

  const showToast = (msg) => {
    const el = els.toast;
    el.textContent = msg;
    el.hidden = false;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = 'toast-in 0.3s ease, toast-out 0.3s ease 2.2s forwards';
    setTimeout(() => { el.hidden = true; }, 2500);
  };

  const render = (payload) => {
    const data = payload;
    els.resultCard.hidden = false;
    els.resultCard.style.animation = 'none';
    void els.resultCard.offsetWidth;
    els.resultCard.style.animation = 'slide-up 0.4s ease backwards';
    if (els.panelOutput) els.panelOutput.classList.add('has-result');

    els.resultMeta.innerHTML = '';
    const chips = [
      { label: `severity: ${data.severity}`, cls: severityClass(data.severity) },
      { label: `verdict: ${data.evidence_verdict}`, cls: verdictClass(data.evidence_verdict) },
      { label: data.human_review_required ? 'human review required' : 'auto-resolvable', cls: data.human_review_required ? 'warn' : 'success' }
    ];
    if (data.confidence !== null && data.confidence !== undefined) {
      chips.push({ label: `confidence: ${data.confidence}`, cls: 'gray' });
    }
    for (const chip of chips) {
      const span = document.createElement('span');
      span.className = 'chip ' + chip.cls;
      span.textContent = chip.label;
      els.resultMeta.appendChild(span);
    }

    const fieldRows = [
      ['ticket_id', 'Ticket ID'],
      ['relevant_transaction_id', 'Relevant TX'],
      ['evidence_verdict', 'Verdict'],
      ['case_type', 'Case Type'],
      ['severity', 'Severity'],
      ['department', 'Department'],
      ['recommended_next_action', 'Action']
    ];

    els.resultGrid.innerHTML = '';
    for (const [key, label] of fieldRows) {
      const cell = document.createElement('div');
      cell.className = 'result-cell';
      const k = document.createElement('div'); k.className = 'k'; k.textContent = label;
      const v = document.createElement('div'); v.className = 'v'; v.textContent = data[key] ?? '—';
      cell.appendChild(k); cell.appendChild(v);
      els.resultGrid.appendChild(cell);
    }

    els.resultReply.textContent = data.customer_reply || '';

    els.resultRaw.textContent = JSON.stringify(payload, null, 2);

    requestAnimationFrame(() => {
      els.resultCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const showError = (message) => {
    let box = els.form.querySelector('.error');
    if (!box) {
      box = document.createElement('div');
      box.className = 'error';
      els.form.appendChild(box);
    } else {
      box.style.animation = 'none';
      void box.offsetWidth;
    }
    box.textContent = message;
    box.style.animation = 'shake 0.4s ease';
  };

  const clearError = () => {
    const box = els.form.querySelector('.error');
    if (box) box.remove();
  };

  const parseHistory = (raw) => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) throw new Error('must be a JSON array');
      return parsed;
    } catch (err) {
      throw new Error('Invalid transaction history: ' + err.message);
    }
  };

  const submit = async (ev) => {
    ev.preventDefault();
    clearError();

    const complaint = els.complaint.value.trim();
    if (!complaint) {
      showError('Please enter a complaint.');
      els.complaint.focus();
      return;
    }

    const ticketId = els.ticketId ? els.ticketId.value.trim() : ('TKT-' + Date.now());
    const channel = els.channel ? els.channel.value : 'in_app_chat';
    const userType = els.userType ? els.userType.value : 'customer';

    let history;
    try {
      history = parseHistory(els.history.value);
    } catch (err) {
      showError(err.message);
      return;
    }

    els.submit.disabled = true;
    els.submit.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation: spin 0.8s linear infinite"><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></svg> Analyzing…';
    els.loading.hidden = false;

    try {
      const res = await fetch('/api/analyze-ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticket_id: ticketId,
          complaint,
          channel,
          user_type: userType,
          transaction_history: history
        })
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json?.error?.message || 'Analysis failed (' + res.status + ')';
        showError(msg);
        return;
      }
      render(json.data || json);
    } catch (err) {
      showError('Network error: ' + err.message);
    } finally {
      els.submit.disabled = false;
      els.submit.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 2 11 13 22 22 15 11 22 2"/><line x1="22" y1="2" x2="9" y2="15"/></svg> Analyze';
      els.loading.hidden = true;
    }
  };

  const updateCharCount = () => {
    const len = els.complaint.value.length;
    els.charCount.textContent = len + ' characters';
  };

  els.complaint.addEventListener('input', updateCharCount);
  updateCharCount();

  els.form.addEventListener('submit', submit);

  els.sample.addEventListener('click', () => {
    els.complaint.value = "I sent 5000 taka to a wrong number around 2pm today. The number was supposed to be 01712345678 but I think I typed it wrong. Please help me get my money back.";
    els.history.value = JSON.stringify([
      { transaction_id: "TXN-9101", timestamp: "2026-04-14T14:08:22Z", type: "transfer", amount: 5000, counterparty: "+8801719876543", status: "completed" }
    ], null, 2);
    if (els.ticketId) els.ticketId.value = 'TKT-SAMPLE';
    updateCharCount();
    clearError();
    els.resultCard.hidden = true;
    if (els.panelOutput) els.panelOutput.classList.remove('has-result');
    showToast('Sample complaint loaded');
  });

  els.clear.addEventListener('click', () => {
    els.form.reset();
    els.ticketId.value = 'TKT-001';
    els.resultCard.hidden = true;
    if (els.panelOutput) els.panelOutput.classList.remove('has-result');
    updateCharCount();
    clearError();
    showToast('Form cleared');
  });

  if (els.copyBtn) {
    els.copyBtn.addEventListener('click', () => {
      const text = els.resultRaw.textContent;
      if (!text) return;
      navigator.clipboard.writeText(text).then(() => {
        showToast('Report copied to clipboard');
      }).catch(() => {
        showToast('Failed to copy');
      });
    });
  }

  checkHealth();
  setInterval(checkHealth, 30000);
})();
