// Shared helpers: safe HTML templating, API client, toasts, formatting.
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const raw = (s) => ({ __raw: s });
const fmtVal = (v) => (v == null || v === false ? '' : Array.isArray(v) ? v.map(fmtVal).join('') : typeof v === 'object' && '__raw' in v ? v.__raw : esc(v));
// html`...` escapes every ${value} automatically, so user text can never run as code (XSS protection).
export const html = (s, ...v) => raw(s.reduce((o, x, i) => o + x + (i < v.length ? fmtVal(v[i]) : ''), ''));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export class ApiError extends Error { constructor(msg, status, fields) { super(msg); this.status = status; this.fields = fields || {}; } }
export async function api(method, url, body) {
  let res;
  try {
    res = await fetch('/api' + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'DecisionJournal' }, body: body ? JSON.stringify(body) : undefined });
  } catch { throw new ApiError('Cannot reach the app. Check that it is still running, then try again.', 0); }
  let data = {}; try { data = await res.json(); } catch {}
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/auth/')) window.dispatchEvent(new CustomEvent('session-ended'));
    throw new ApiError(data.error || 'Something went wrong. Please try again.', res.status, data.fields);
  }
  return data;
}
export function toast(msg, type = 'ok') {
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg;
  $('#toasts').append(t); setTimeout(() => t.remove(), type === 'err' ? 6000 : 3500);
}
export function confirmDialog(title, text, okLabel = 'Delete') {
  return new Promise((resolve) => {
    const d = document.createElement('dialog'); d.className = 'dialog';
    d.innerHTML = html`<h2>${title}</h2><p>${text}</p><div class="row end"><button class="btn" value="no">Keep it</button><button class="btn danger" value="yes">${okLabel}</button></div>`.__raw;
    d.addEventListener('click', (e) => { const v = e.target.value; if (v) { d.close(); resolve(v === 'yes'); } });
    d.addEventListener('cancel', () => resolve(false)); d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
  });
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fdate = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${+d} ${MON[+m - 1]} ${y}`; };
export const pad = (n) => String(n).padStart(2, '0');
export function addMonths(s, n) {
  const [y, m, d] = s.split('-').map(Number); const t = new Date(y, m - 1 + n, 1);
  t.setDate(Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export const MATCH = { matched: 'Matched', partial: 'Partly matched', not_matched: 'Did not match' };
export const STATUS_CLASS = { 'Not Yet Due': 'notdue', Due: 'due', Overdue: 'overdue', Completed: 'done' };
export const statusBadge = (s) => html`<span class="badge ${STATUS_CLASS[s]}">${s}</span>`;
export const matchBadge = (m) => (m ? html`<span class="badge m-${m}">${MATCH[m]}</span>` : '');
export const dueText = (d) => d.status === 'Completed' ? 'Review completed' : d.days_to_review > 0 ? `Review in ${d.days_to_review} day${d.days_to_review === 1 ? '' : 's'}` : d.days_to_review === 0 ? 'Review is due today' : `Review overdue by ${-d.days_to_review} day${d.days_to_review === -1 ? '' : 's'}`;
export const dots = (n, label) => n ? html`<span class="dots" title="${label}: ${n} of 5" aria-label="${label}: ${n} of 5">${[1, 2, 3, 4, 5].map((i) => html`<i class="${i <= n ? 'on' : ''}"></i>`)}</span>` : html`<span class="muted">not rated</span>`;
export const CATEGORIES = ['Education', 'Career', 'Business', 'Finance', 'Personal', 'Other'];
export const MOODS = { calm: 'Calm', excited: 'Excited', stressed: 'Stressed', rushed: 'In a rush', tired: 'Tired', pressured: 'Under pressure' };
export const nl = (s) => html`<span class="pre">${s}</span>`;
