// All screens. Each view receives the <main> element and fills it.
import { html, raw, $, $$, api, ApiError, toast, confirmDialog, fdate, addMonths, localToday, MATCH, statusBadge, matchBadge, dueText, dots, CATEGORIES, MOODS, nl, icon, level, RISK } from './lib.js';

export const state = { user: null, config: {}, prompts: null };
const go = (h) => { location.hash = h; };
const getPrompts = async () => (state.prompts ||= await api('GET', '/prompts'));

/* ---------- form helpers ---------- */
function showErrors(form, err) {
  $$('.err, .formerr', form).forEach((e) => e.remove()); $$('.invalid', form).forEach((e) => e.classList.remove('invalid'));
  const box = document.createElement('div'); box.className = 'formerr'; box.setAttribute('role', 'alert'); box.textContent = err.message; form.prepend(box);
  let first = null;
  for (const [k, msg] of Object.entries(err.fields || {})) {
    const input = form.elements[k]; const wrap = input?.closest?.('label.f') || input?.closest?.('.fieldset'); if (!wrap) continue;
    wrap.classList.add('invalid'); const d = document.createElement('div'); d.className = 'err'; d.textContent = msg; wrap.append(d); first ||= input;
  }
  (first || box).scrollIntoView({ block: 'center', behavior: 'smooth' }); first?.focus?.();
}
const field = (label, name, o = {}) => {
  const { type = 'text', value = '', req, hint, rows, ph = '', opt } = o;
  const control = rows ? html`<textarea name="${name}" id="f_${name}" rows="${rows}" placeholder="${ph}" ${req ? raw('required') : ''}>${value ?? ''}</textarea>`
    : html`<input type="${type}" name="${name}" id="f_${name}" value="${value ?? ''}" placeholder="${ph}" ${req ? raw('required') : ''}>`;
  return html`<label class="f ${opt ? 'opt' : ''}" for="f_${name}">${label}${req ? html` <span class="req" aria-hidden="true">*</span>` : ''}${hint ? html`<span class="hint">${hint}</span>` : ''}${control}</label>`;
};
const scale = (label, name, value, lo, hi, hint) => html`<div class="fieldset" style="margin-bottom:1rem"><div style="font-weight:600" id="l_${name}">${label}</div><div class="hint muted small">${hint}</div>
  <div class="scale" role="radiogroup" aria-labelledby="l_${name}">${[1, 2, 3, 4, 5].map((n) => html`<label class="pill"><input type="radio" name="${name}" value="${n}" ${value === n ? raw('checked') : ''}><span>${n}</span></label>`)}</div>
  <div class="scalenote"><span>1 = ${lo}</span><span>5 = ${hi}</span></div></div>`;
const promptBox = (p, answer = '') => html`<div class="prompt"><strong>${p.title}</strong><p class="small" style="margin:.2rem 0 .4rem">${p.question}</p><textarea name="refl_${p.key}" aria-label="${p.title}: your thoughts" placeholder="Your thoughts (optional)">${answer}</textarea></div>`;
const submitLock = async (btn, fn) => { btn.disabled = true; try { await fn(); } finally { btn.disabled = false; } };

/* ---------- auth ---------- */
export function authView(root, mode) {
  const reg = mode === 'register';
  root.innerHTML = html`<div class="auth"><section class="hero"><div class="row"><div class="brand" style="color:#fff"><span class="logo" style="background:rgba(255,255,255,.2)"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="stroke:#fff"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span>Decision Journal</div></div>
    <div><h1>Write down why you decided. Check back later.</h1>
    <ul><li>Save your reasoning before you know how things turn out.</li><li>Come back after six months and compare what you expected with what happened.</li><li>Spot recurring habits and biases in your own thinking. Your journal stays private.</li></ul></div>
    <p class="quote">&ldquo;What decisions am I waiting to learn from?&rdquo;</p></section>
    <section class="authform"><form class="card" id="authform" novalidate><h2>${reg ? 'Create your account' : 'Welcome back'}</h2><p class="muted small">${reg ? 'It takes less than a minute.' : 'Log in to open your journal.'}</p>
      ${reg ? field('Your name', 'name', { req: true, ph: 'e.g. Ayesha Khan' }) : ''}
      ${field('Email', 'email', { type: 'email', req: true, ph: 'you@example.com' })}
      ${field('Password', 'password', { type: 'password', req: true, hint: reg ? 'At least 8 characters, with a letter and a number.' : '' })}
      <button class="btn primary" style="width:100%;justify-content:center" type="submit">${reg ? 'Create account' : 'Log in'}</button>
      <p class="small" style="margin:1rem 0 0;text-align:center">${reg ? html`Already have an account? <a href="#/login">Log in</a>` : html`New here? <a href="#/register">Create an account</a>`}</p>
      ${state.config.demo && !reg ? html`<p class="note small">Demo mode: log in with <b>demo@example.com</b> / <b>Demo@12345</b></p>` : ''}</form></section></div>`.__raw;
  const form = $('#authform'); const pw = form.elements.password; pw.autocomplete = reg ? 'new-password' : 'current-password';
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = $('button', form);
    await submitLock(btn, async () => {
      try {
        const body = { email: form.elements.email.value, password: pw.value }; if (reg) body.name = form.elements.name.value;
        const r = await api('POST', reg ? '/auth/register' : '/auth/login', body);
        state.user = r.user; toast(r.message || `Welcome back, ${r.user.name}.`); window.dispatchEvent(new Event('authed'));
      } catch (err) { showErrors(form, err); }
    });
  });
}

/* ---------- dashboard ---------- */
export async function dashboard(main) {
  const d = await api('GET', '/dashboard'); const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'; const rev = d.outcomes.matched + d.outcomes.partial + d.outcomes.not_matched;
  const overdue = d.attention.filter((x) => x.status === 'Overdue').length;
  main.innerHTML = html`<div class="welcome"><div><div class="eyebrow" style="margin-bottom:.4rem">${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div><h1>${greet}, ${state.user.name.split(' ')[0]}. Let&rsquo;s reflect on your decisions.</h1><p>Track your thinking, evaluate your predictions, and learn from your experiences.</p></div><a class="btn primary" href="#/decisions/new">${icon('plus')}New Decision</a></div>
  ${d.has_sample ? html`<div class="banner"><span><b>You are looking at sample data.</b> Remove it whenever you are ready to start your own.</span><button class="btn sm" id="rmsample">Remove sample data</button></div>` : ''}
  ${!d.total ? html`<div class="card" style="padding:1.75rem"><div class="eyebrow">Getting started</div><h2 style="font-size:1.2rem;margin:.3rem 0 1.2rem">How your journal works</h2><div class="grid g4"><div><h3>1. Record a decision</h3><p class="muted small">Write what you chose and why. It is saved exactly as you wrote it.</p></div><div><h3>2. Pick a review date</h3><p class="muted small">Six months is suggested. Long enough for results to show.</p></div><div><h3>3. Look back</h3><p class="muted small">Compare what you expected with what happened, and note what you learned.</p></div><div><h3>4. See your patterns</h3><p class="muted small">Analytics show where your judgment is strong and where to slow down.</p></div></div>
    <div class="row" style="margin-top:1.2rem"><a class="btn primary" href="#/decisions/new">Record your first decision</a><button class="btn" id="addsample">Try it with sample data</button></div></div>` : html`
  <div class="bento">
    <section class="card waiting span-7"><div class="cardhead" style="align-items:flex-start"><div><div class="eyebrow">Needs your attention</div><p class="q">What decisions am I waiting to learn from?</p><p class="muted small" style="margin:0">${d.due_now ? `${d.due_now} review${d.due_now === 1 ? ' is' : 's are'} ready${overdue ? `, ${overdue} overdue` : ''}.` : 'Nothing is due right now.'}</p></div><a href="#/reviews">All reviews</a></div>
      ${d.attention.length ? html`<ul class="wl">${d.attention.map((x) => html`<li class="${x.status === 'Overdue' ? 'overdue' : ''}"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta" style="margin-top:.3rem;display:flex;gap:.5rem;flex-wrap:wrap;align-items:center">${statusBadge(x.status)}<span class="chip">${x.category}</span><span class="muted small">${x.status === 'Overdue' ? `${x.days_overdue} days overdue` : 'due today'}</span></div></div><a class="btn sm ${x.status === 'Overdue' ? 'primary' : ''}" href="#/decisions/${x.id}/review">Review now</a></li>`)}</ul>`
        : html`<div class="empty" style="padding:1.25rem"><h3>You are all caught up</h3><p class="small" style="margin:0">No reviews are waiting. Nice work.</p></div>`}
      ${d.upcoming?.length ? html`<div class="eyebrow" style="margin:1.2rem 0 .3rem">Coming up next</div><ul class="list">${d.upcoming.slice(0, 3).map((x) => html`<li class="item" style="padding:.55rem 0"><a class="title small" href="#/decisions/${x.id}">${x.title}</a><span class="muted small">in ${x.days_left} day${x.days_left === 1 ? '' : 's'} &middot; ${fdate(x.review_date)}</span></li>`)}</ul>` : ''}
    </section>
    <div class="span-5 grid" style="grid-template-columns:1fr 1fr;align-content:start">
      ${kpi('Total decisions', d.total, 'layers', 'prim', 'All entries in your journal')}
      ${kpi('Reviews due now', d.due_now, 'hourglass', overdue ? 'alert' : d.due_now ? 'warn' : '', `${d.pending} pending in total`)}
      ${kpi('Completed reviews', d.completed, 'check', 'good', d.total ? `${Math.round((d.completed / d.total) * 100)}% of decisions` : '')}
      ${kpi('Average confidence', d.avg_confidence != null ? html`${d.avg_confidence}<small style="font-size:.9rem;color:var(--muted)"> / 5</small>` : '-', 'gauge', '', 'At decision time, not accuracy')}
    </div>
    <section class="card span-8"><div class="cardhead"><div><h2>Decision activity</h2><p class="muted small" style="margin:0">Decisions recorded per month, last 12 months</p></div></div><div class="chartbox sm"><canvas id="actChart" aria-label="Decisions recorded per month" role="img"></canvas></div></section>
    <section class="card span-4"><div class="cardhead"><h2>Expected vs actual</h2><a href="#/reports">Analytics</a></div>${rev ? html`<div class="bar" role="img" aria-label="${d.outcomes.matched} matched, ${d.outcomes.partial} partly matched, ${d.outcomes.not_matched} did not match">${['matched', 'partial', 'not_matched'].map((k) => html`<i class="c-${k}" style="width:${(d.outcomes[k] / rev) * 100}%"></i>`)}</div>
      <div class="legend" style="flex-direction:column;gap:.35rem">${['matched', 'partial', 'not_matched'].map((k) => html`<span><b class="c-${k}"></b>${MATCH[k]}: <strong style="color:var(--text)">${d.outcomes[k]}</strong></span>`)}</div><p class="note small" style="margin-bottom:0">A result that did not match is information, not a failure.</p>` : html`<div class="empty" style="padding:1rem"><h3>No outcomes yet</h3><p class="small">Complete a review to see how your expectations held up.</p></div>`}</section>
  </div>
  <section class="card" style="padding:0;overflow:hidden"><div class="cardhead" style="padding:1.1rem 1.25rem 0"><h2>Recent decisions</h2><a href="#/decisions">See all decisions</a></div>
    <div class="tablewrap" style="margin-top:.6rem"><table class="dt"><thead><tr><th>Decision</th><th>Category</th><th>Confidence</th><th>Risk</th><th>Created</th><th>Status</th></tr></thead>
    <tbody>${d.recent.map((x) => html`<tr><td><a href="#/decisions/${x.id}">${x.title}</a></td><td><span class="chip">${x.category}</span></td><td>${level(x.confidence, 'Confidence')}</td><td>${level(x.risk, 'Risk', 'risk')}</td><td class="muted">${fdate(x.decision_date)}</td><td><div class="row" style="flex-wrap:nowrap">${statusBadge(x.status)}${matchBadge(x.match)}</div></td></tr>`)}</tbody></table></div></section>`}`.__raw;
  $('#addsample')?.addEventListener('click', async () => { try { toast((await api('POST', '/sample')).message); window.dispatchEvent(new Event('data-changed')); dashboard(main); } catch (e) { toast(e.message, 'err'); } });
  $('#rmsample')?.addEventListener('click', async () => { if (await confirmDialog('Remove sample data?', 'Only the sample decisions are removed. Your own entries stay.', 'Remove')) { toast((await api('DELETE', '/sample')).message); window.dispatchEvent(new Event('data-changed')); dashboard(main); } });
  const cv = $('#actChart'); if (cv && typeof Chart !== 'undefined' && d.activity) {
    const css = getComputedStyle(document.documentElement); const col = (v) => css.getPropertyValue(v).trim();
    Chart.defaults.font.family = css.getPropertyValue('--font'); Chart.defaults.color = col('--muted');
    const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    new Chart(cv, { type: 'bar', data: { labels: d.activity.map((a) => M[+a.month.slice(5) - 1]), datasets: [{ label: 'Decisions', data: d.activity.map((a) => a.count), backgroundColor: col('--primary'), borderRadius: 5, maxBarThickness: 26 }] },
      options: { maintainAspectRatio: false, responsive: true, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, border: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: col('--line') }, border: { display: false } } } } });
  }
}
const kpi = (label, value, ic, cls, sub) => html`<div class="card stat ${cls}" style="margin:0"><div class="top"><span>${label}</span><span class="ico">${icon(ic)}</span></div><b>${value}</b><small>${sub}</small></div>`;

/* ---------- reviews ---------- */
export async function reviews(main) {
  const [due, over, notyet, done] = await Promise.all(['Due', 'Overdue', 'Not Yet Due', 'Completed'].map((s) => api('GET', '/decisions?sort=review&status=' + encodeURIComponent(s))));
  const waiting = [...over.decisions, ...due.decisions];
  const rowItem = (x, extra) => html`<li class="item"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta">${statusBadge(x.status)}<span class="chip">${x.category}</span><span class="muted small">${dueText(x)} &middot; ${fdate(x.review_date)}</span></div></div>${extra}</li>`;
  main.innerHTML = html`<div class="pagehead"><div><h1>Reviews</h1><p class="muted">Revisit past decisions and compare what you expected with what actually happened.</p></div><a class="btn" href="#/analysis">${icon('file')}Six-month analysis</a></div>
  <section class="card waiting"><div class="cardhead"><div><div class="eyebrow">Ready now</div><p class="q">What decisions am I waiting to learn from?</p></div><span class="muted small">${waiting.length} waiting</span></div>
    ${waiting.length ? html`<ul class="wl">${waiting.map((x) => html`<li class="${x.status === 'Overdue' ? 'overdue' : ''}"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div style="margin-top:.3rem;display:flex;gap:.5rem;flex-wrap:wrap;align-items:center">${statusBadge(x.status)}<span class="chip">${x.category}</span><span class="muted small">${dueText(x)}</span></div></div><a class="btn sm primary" href="#/decisions/${x.id}/review">Start review</a></li>`)}</ul>`
      : html`<div class="empty" style="padding:1.25rem"><div class="ico">${icon('check')}</div><h3>You are all caught up</h3><p class="small" style="margin:0">No reviews are due. Upcoming ones are listed below.</p></div>`}</section>
  <div class="grid g2"><section class="card"><div class="cardhead"><h2>Upcoming</h2><span class="muted small">${notyet.total}</span></div>${notyet.decisions.length ? html`<ul class="list">${notyet.decisions.slice(0, 10).map((x) => rowItem(x, ''))}</ul>` : html`<p class="muted small">Nothing scheduled yet.</p>`}</section>
  <section class="card"><div class="cardhead"><h2>Completed</h2><span class="muted small">${done.total}</span></div>${done.decisions.length ? html`<ul class="list">${done.decisions.slice(0, 10).map((x) => rowItem(x, matchBadge(x.latest_match)))}</ul>` : html`<p class="muted small">Completed reviews will appear here.</p>`}</section></div>`.__raw;
}

/* ---------- decision list ---------- */
export async function decisions(main) {
  const pre = state.pendingSearch || ''; state.pendingSearch = ''; let view = 'table'; try { view = localStorage.getItem('dj_view') || 'table'; } catch {}
  main.innerHTML = html`<div class="pagehead"><div><h1>My decisions</h1><p class="muted">Search and filter everything you have recorded.</p></div><a class="btn primary" href="#/decisions/new">${icon('plus')}New Decision</a></div>
  <form class="card filters" id="flt" role="search"><label class="wide">Search<input type="text" name="q" placeholder="Search by title" value="${pre}"></label>
    <label>Category<select name="category"><option value="">All</option>${CATEGORIES.map((c) => html`<option>${c}</option>`)}</select></label>
    <label>Status<select name="status"><option value="">All</option>${['Not Yet Due', 'Due', 'Overdue', 'Completed'].map((c) => html`<option>${c}</option>`)}</select></label>
    <label>Confidence<select name="conf"><option value="">Any</option><option value="low">Low (1-2)</option><option value="mid">Medium (3)</option><option value="high">High (4-5)</option></select></label>
    <label>Risk<select name="risk"><option value="">Any</option><option value="low">Low (1-2)</option><option value="mid">Medium (3)</option><option value="high">High (4-5)</option></select></label>
    <label>Outcome<select name="outcome"><option value="">All</option><option value="matched">Matched</option><option value="partial">Partly matched</option><option value="not_matched">Did not match</option><option value="none">Not recorded yet</option></select></label>
    <label>From<input type="date" name="from"></label><label>To<input type="date" name="to"></label>
    <label>Sort by<select name="sort"><option value="">Newest first</option><option value="review">Review date</option><option value="title">Title A-Z</option></select></label><button type="button" class="btn" id="clr">Clear filters</button></form>
  <div id="results" aria-live="polite"></div>`.__raw;
  const form = $('#flt'); let timer;
  const band = (v, n) => !v || (!!n && (v === 'low' ? n <= 2 : v === 'mid' ? n === 3 : n >= 4));
  async function load() {
    const fd = [...new FormData(form)].filter(([, v]) => v); const conf = form.elements.conf.value, risk = form.elements.risk.value;
    const q = new URLSearchParams(fd.filter(([k]) => k !== 'conf' && k !== 'risk')).toString();
    const r = await api('GET', '/decisions?' + q); const filtered = fd.length > 0;
    const list = r.decisions.filter((x) => band(conf, x.confidence) && band(risk, x.risk));
    const seg = html`<div class="seg" role="group" aria-label="View"><button type="button" data-view="table" aria-pressed="${view === 'table'}">${icon('table')}Table</button><button type="button" data-view="cards" aria-pressed="${view === 'cards'}">${icon('grid')}Cards</button></div>`;
    const head = html`<div class="row between" style="margin-bottom:.75rem"><span class="muted small">${list.length} decision${list.length === 1 ? '' : 's'}</span>${seg}</div>`;
    const body = view === 'cards' ? html`<ul class="dgrid list">${list.map((x) => html`<li class="dcard item"><div class="row between" style="width:100%"><span class="chip">${x.category}</span>${statusBadge(x.status)}</div><a class="title" href="#/decisions/${x.id}">${x.title}</a>
        <div class="row" style="gap:1rem"><span class="small muted">Confidence ${level(x.confidence, 'Confidence')}</span><span class="small muted">Risk ${level(x.risk, 'Risk', 'risk')}</span></div>
        <div class="foot" style="width:100%"><span>Created ${fdate(x.decision_date)}</span><span>Review ${fdate(x.review_date)}</span>${matchBadge(x.latest_match)}</div></li>`)}</ul>`
      : html`<div class="card" style="padding:0;overflow:hidden"><div class="tablewrap"><table class="dt"><thead><tr><th>Title</th><th>Category</th><th>Confidence</th><th>Risk</th><th>Created</th><th>Review date</th><th>Status</th></tr></thead>
        <tbody>${list.map((x) => html`<tr class="item"><td><a class="title" href="#/decisions/${x.id}">${x.title}</a></td><td><span class="chip">${x.category}</span></td><td>${level(x.confidence, 'Confidence')}</td><td>${level(x.risk, 'Risk', 'risk')}</td><td class="muted">${fdate(x.decision_date)}</td><td class="muted">${fdate(x.review_date)}</td><td><div class="row" style="flex-wrap:nowrap">${statusBadge(x.status)}${matchBadge(x.latest_match)}</div></td></tr>`)}</tbody></table></div></div>`;
    $('#results').innerHTML = (list.length ? html`${head}${body}`
      : html`<div class="card empty"><div class="ico">${icon('search')}</div><h3>${filtered ? 'No decisions match these filters' : 'No decisions yet'}</h3><p>${filtered ? 'Try removing a filter or searching different words.' : 'Record your first decision to start your journal.'}</p><a class="btn ${filtered ? '' : 'primary'}" href="#/decisions${filtered ? '' : '/new'}" id="${filtered ? 'clr2' : ''}">${filtered ? 'Clear filters' : 'Record a decision'}</a></div>`).__raw;
    $('#clr2')?.addEventListener('click', (e) => { e.preventDefault(); form.reset(); form.elements.q.value = ''; load(); });
    $$('[data-view]').forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; try { localStorage.setItem('dj_view', view); } catch {} load(); }));
  }
  form.addEventListener('input', (e) => { clearTimeout(timer); timer = setTimeout(load, e.target.name === 'q' ? 250 : 0); });
  $('#clr').addEventListener('click', () => { form.reset(); form.elements.q.value = ''; load(); }); form.addEventListener('submit', (e) => e.preventDefault()); await load();
}

/* ---------- decision form (new / edit) ---------- */
const TEMPLATES = {
  job: { category: 'Career', title: 'Job offer: ' },
  study: { category: 'Education', title: 'Course choice: ' },
  buy: { category: 'Finance', title: 'Purchase: ' },
  invest: { category: 'Finance', title: 'Money decision: ' },
  other: { category: 'Other', title: '' },
};
export async function decisionForm(main, id) {
  const P = await getPrompts(); const edit = !!id; let d = {};
  if (edit) d = (await api('GET', '/decisions/' + id)).decision;
  const rf = (k) => d.reflections?.find((x) => x.prompt_key === k)?.answer || '';
  const dprompts = P.prompts.filter((p) => p.stage === 'decision'); const date0 = d.decision_date || localToday();
  const STEPS = ['The decision', 'Your reasoning', 'Your mindset', 'Review plan'];
  main.innerHTML = html`<div class="pagehead"><div><h1>${edit ? 'Edit decision' : 'Record a decision'}</h1><p class="muted">${edit ? 'Fix a typo or add detail. Your original reasoning stays on record.' : 'Write it the way you think it right now. Honest beats polished.'}</p></div>
    <label class="row small" style="cursor:pointer"><input type="checkbox" id="quick"> Quick mode (required fields only)</label></div>
  <form class="card" id="df" novalidate><ol class="steps" aria-label="Progress">${STEPS.map((s, i) => html`<li class="${i === 0 ? 'on' : ''}">${s}</li>`)}</ol>
  <section class="step on" data-step="0"><h2>What are you deciding?</h2>
    ${!edit ? html`<label class="f opt">Start from a template <span class="hint">Optional. Fills in a few helpful starting points.</span><select id="tpl"><option value="">No template</option><option value="job">Job offer</option><option value="study">Course or degree choice</option><option value="buy">Big purchase</option><option value="invest">Money or investment</option><option value="other">Other</option></select></label>` : ''}
    ${field('Title', 'title', { req: true, value: d.title, ph: 'e.g. Accept the internship offer' })}
    <label class="f" for="f_category">Category <span class="req" aria-hidden="true">*</span><select name="category" id="f_category"><option value="">Choose a category</option>${CATEGORIES.map((c) => html`<option ${d.category === c ? raw('selected') : ''}>${c}</option>`)}</select></label>
    ${field('Date of decision', 'decision_date', { type: 'date', req: true, value: date0, hint: 'When you made (or will make) the choice.' })}
    ${field('Describe the situation', 'description', { req: true, rows: 3, value: d.description, ph: 'What is going on, and what needs to be decided?' })}</section>
  <section class="step" data-step="1"><h2>Your reasoning</h2>
    ${field('What did you choose?', 'selected_option', { req: true, value: d.selected_option, ph: 'The option you picked or the action you will take' })}
    ${field('Why? Your main reasons', 'reasons', { req: true, rows: 4, value: d.reasons })}
    ${field('What do you expect to happen?', 'expected_outcome', { req: true, rows: 3, value: d.expected_outcome, hint: 'Be specific enough that you can check it later.' })}
    ${field('Evidence you used', 'evidence', { rows: 2, value: d.evidence, opt: true, hint: 'Optional. Facts, numbers, advice you relied on.' })}</section>
  <section class="step" data-step="2"><h2>Your mindset</h2>
    ${scale('How confident are you that this is the right call?', 'confidence', d.confidence, 'Very low', 'Very high', 'Rate it now. You will see how well it holds up later.')}
    ${scale('How risky does it feel?', 'risk', d.risk, 'Very low', 'Very high', 'How much could go wrong?')}
    <label class="f opt" for="f_mood">How are you feeling right now?<span class="hint">Optional. Mood can quietly shape decisions.</span><select name="mood" id="f_mood"><option value="">Prefer not to say</option>${Object.entries(MOODS).map(([k, v]) => html`<option value="${k}" ${d.mood === k ? raw('selected') : ''}>${v}</option>`)}</select></label>
    <div class="opt">${field('Pre-mortem: imagine it went badly. What is the most likely reason?', 'premortem', { rows: 2, value: d.premortem, hint: 'Optional. Naming the risk now makes it easier to avoid.' })}
    <p class="note small">${P.disclaimer}</p>${dprompts.map((p) => promptBox(p, rf(p.key)))}</div></section>
  <section class="step" data-step="3"><h2>When will you look back?</h2>
    <label class="f" for="f_review_date">Review date <span class="hint">We suggest six months: long enough for results to show, short enough to remember how you felt.</span><input type="date" name="review_date" id="f_review_date" value="${d.review_date || addMonths(date0, 6)}"></label>
    <div class="row" style="margin-bottom:1rem"><button type="button" class="btn" data-m="1">In 1 month</button><button type="button" class="btn" data-m="3">In 3 months</button><button type="button" class="btn" data-m="6">In 6 months (suggested)</button></div>
    <div class="opt">${field('Extra notes', 'notes', { rows: 2, value: d.notes, hint: 'Optional.' })}</div><div id="summary" class="opt"></div></section>
  <div class="row between stepnav"><button type="button" class="btn" id="back">Back</button><div class="row"><a class="btn ghost" href="#/decisions">Cancel</a><button type="button" class="btn primary" id="next">Continue</button><button type="submit" class="btn primary" id="save" hidden>${edit ? 'Save changes' : 'Save decision'}</button></div></div>
  <div class="row end quicksave"><a class="btn ghost" href="#/decisions">Cancel</a><button type="submit" class="btn primary" id="qsave">${edit ? 'Save changes' : 'Save decision'}</button></div></form>`.__raw;

  const form = $('#df'); let step = 0, reviewTouched = edit; const secs = $$('.step', form), marks = $$('.steps li', form);
  const show = (n) => { step = n; secs.forEach((s, i) => s.classList.toggle('on', i === n)); marks.forEach((m, i) => { m.className = i === n ? 'on' : i < n ? 'done' : ''; });
    $('#back').style.visibility = n ? 'visible' : 'hidden'; $('#next').hidden = n === 3; $('#save').hidden = n !== 3; if (n === 3) summary(); scrollTo({ top: 0 }); };
  const summary = () => { const v = (k) => form.elements[k]?.value.trim(); const r = (k) => form.querySelector(`input[name="${k}"]:checked`)?.value;
    $('#summary').innerHTML = html`<section class="recap" style="margin-top:.5rem"><span class="stamp">Summary before saving</span><dl style="margin:0"><dt>Decision</dt><dd>${v('title') || '-'} <span class="chip" style="font-family:var(--font)">${v('category') || '-'}</span></dd><dt>What you chose</dt><dd>${v('selected_option') || '-'}</dd><dt>You expect</dt><dd>${v('expected_outcome') || '-'}</dd>
      <dt>Confidence / risk</dt><dd>${r('confidence') ? `${r('confidence')}/5` : 'not rated'} &middot; ${r('risk') ? `${RISK(+r('risk'))} risk` : 'risk not rated'}</dd></dl></section>`.__raw; };
  const REQ = { 0: ['title', 'category', 'decision_date', 'description'], 1: ['selected_option', 'reasons', 'expected_outcome'] };
  const NAMES = { title: 'Title', category: 'Category', decision_date: 'Date', description: 'Description', selected_option: 'Your choice', reasons: 'Reasons', expected_outcome: 'Expected outcome' };
  const check = (n) => { const fields = {}; for (const k of REQ[n] || []) if (!form.elements[k].value.trim()) fields[k] = `${NAMES[k]} is required.`; if (Object.keys(fields).length) { showErrors(form, { message: 'Please fill in the highlighted fields.', fields }); return false; } return true; };
  $('#next').addEventListener('click', () => { if (check(step)) { $$('.err, .formerr', form).forEach((e) => e.remove()); show(step + 1); } });
  $('#back').addEventListener('click', () => show(step - 1));
  $('#quick').addEventListener('change', (e) => form.classList.toggle('quick', e.target.checked));
  form.elements.decision_date.addEventListener('change', (e) => { if (!reviewTouched && e.target.value) form.elements.review_date.value = addMonths(e.target.value, 6); });
  form.elements.review_date.addEventListener('input', () => { reviewTouched = true; });
  $$('[data-m]', form).forEach((b) => b.addEventListener('click', () => { $$('[data-m]', form).forEach((x) => x.classList.toggle('primary', x === b)); form.elements.review_date.value = addMonths(form.elements.decision_date.value || localToday(), +b.dataset.m); reviewTouched = true; }));
  $('#tpl')?.addEventListener('change', (e) => { const t = TEMPLATES[e.target.value]; if (!t) return; form.elements.category.value = t.category; if (!form.elements.title.value) form.elements.title.value = t.title; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); const quick = form.classList.contains('quick'); if (!check(0) || !check(1)) return;
    const g = (n) => form.elements[n].value.trim(); const rad = (n) => { const c = form.querySelector(`input[name="${n}"]:checked`); return c ? +c.value : null; };
    const body = { title: g('title'), category: g('category'), decision_date: g('decision_date'), description: g('description'), selected_option: g('selected_option'), reasons: g('reasons'), expected_outcome: g('expected_outcome'),
      alternatives: d.alternatives || '', evidence: g('evidence'), assumptions: d.assumptions || '', confidence: rad('confidence'), risk: rad('risk'), mood: g('mood') || null, premortem: g('premortem'), notes: g('notes'),
      review_date: g('review_date') || addMonths(g('decision_date'), 6), reflections: $$('[name^="refl_"]', form).map((t) => ({ prompt_key: t.name.slice(5), answer: t.value.trim() })) };
    if (quick && !edit) { body.review_date = addMonths(body.decision_date, 6); }
    await submitLock($(quick ? '#qsave' : '#save'), async () => {
      try { const r = edit ? await api('PUT', '/decisions/' + id, body) : await api('POST', '/decisions', body); toast(r.message); go('#/decisions/' + (edit ? id : r.id)); }
      catch (err) { const bad = Object.keys(err.fields || {})[0]; if (bad) { const s = form.elements[bad]?.closest('.step'); if (s) show(+s.dataset.step); } showErrors(form, err); }
    });
  });
  show(0);
}

/* ---------- decision detail ---------- */
export async function decisionDetail(main, id) {
  const { decision: d } = await api('GET', '/decisions/' + id); const P = await getPrompts(); const pt = (k) => P.prompts.find((p) => p.key === k)?.title || k;
  const row = (label, val) => (val ? html`<dt>${label}</dt><dd>${nl(val)}</dd>` : '');
  main.innerHTML = html`<p><a href="#/decisions">&larr; All decisions</a></p>
  <div class="pagehead"><div><h1>${d.title}</h1><div class="row"><span class="chip">${d.category}</span>${statusBadge(d.status)}${matchBadge(d.latest_match)}<span class="muted small">${dueText(d)}</span></div></div>
    <div class="row"><a class="btn primary" href="#/decisions/${d.id}/review">${d.review_count ? 'Add another review' : 'Record outcome'}</a><a class="btn" href="#/decisions/${d.id}/edit">Edit</a><button class="btn dangerline" id="del">Delete</button></div></div>
  <section class="sealed" aria-label="Original record"><span class="stamp">&#128274; Recorded ${fdate(d.decision_date)}</span><p class="muted small" style="margin:0">This is what you thought at the time. Later reviews never overwrite it.</p>
    <dl style="margin:0">${row('Situation', d.description)}${row('What you chose', d.selected_option)}${row('Why', d.reasons)}${row('You expected', d.expected_outcome)}${row('Other options considered', d.alternatives)}${row('Evidence', d.evidence)}${row('Assumptions', d.assumptions)}${row('Pre-mortem: most likely way this goes wrong', d.premortem)}${row('Notes', d.notes)}
    ${d.reflections.map((r) => row(`Reflection: ${pt(r.prompt_key)}`, r.answer))}</dl>
    <div class="row" style="margin-top:1rem"><span class="small">Confidence ${dots(d.confidence, 'Confidence')}</span><span class="small">Perceived risk ${dots(d.risk, 'Risk')}</span>${d.mood ? html`<span class="chip">Felt ${MOODS[d.mood].toLowerCase()}</span>` : ''}</div></section>
  <div class="card"><h2>Review plan</h2><p>Review date: <b>${fdate(d.review_date)}</b> &middot; Six-month mark: <b>${fdate(d.six_month_date)}</b></p></div>
  <h2>Reviews (${d.reviews.length})</h2>
  ${d.reviews.length ? d.reviews.map((v, i) => html`<div class="card"><div class="row between"><h3 style="margin:0">Review ${i + 1} &middot; ${fdate(v.review_date)}</h3><div class="row">${matchBadge(v.match)}<a class="btn" href="#/reviews/${v.id}/edit">Edit</a><button class="btn dangerline" data-delrev="${v.id}">Delete</button></div></div>
    <div class="versus" style="margin:1rem 0"><div class="then"><h4>What you expected</h4>${nl(d.expected_outcome)}</div><div class="now"><h4>What actually happened</h4>${nl(v.actual_outcome)}</div></div>
    ${v.recalled_reasoning ? html`<div class="versus" style="margin-bottom:1rem"><div class="then"><h4>Why you wrote you decided, back then</h4>${nl(d.reasons)}</div><div class="now"><h4>Why you remembered deciding, at review time</h4>${nl(v.recalled_reasoning)}</div></div>` : ''}
    <dl style="margin:0"><dt class="muted small">What you learned</dt><dd style="margin:0 0 .6rem">${nl(v.lessons)}</dd>
    ${v.assumptions_correct ? html`<dt class="muted small">Were your assumptions correct?</dt><dd style="margin:0 0 .6rem">${{ yes: 'Yes', partly: 'Partly', no: 'No' }[v.assumptions_correct]}</dd>` : ''}
    ${v.factors ? html`<dt class="muted small">Factors that affected the result</dt><dd style="margin:0 0 .6rem">${nl(v.factors)}</dd>` : ''}${v.observations ? html`<dt class="muted small">Other observations</dt><dd style="margin:0 0 .6rem">${nl(v.observations)}</dd>` : ''}
    ${v.reflections.map((r) => html`<dt class="muted small">Reflection: ${pt(r.prompt_key)}</dt><dd style="margin:0 0 .6rem">${nl(r.answer)}</dd>`)}
    ${v.process_rating ? html`<dt class="muted small">How good was your decision process? (independent of the result)</dt><dd style="margin:0">${dots(v.process_rating, 'Process')}</dd>` : ''}</dl></div>`)
    : html`<div class="card empty"><h3>No outcome recorded yet</h3><p>When the time comes, record what happened and compare it with what you expected.</p><a class="btn primary" href="#/decisions/${d.id}/review">Record outcome</a></div>`}`.__raw;
  $('#del').addEventListener('click', async () => { if (await confirmDialog('Delete this decision?', 'This also deletes its reviews and cannot be undone.')) { try { toast((await api('DELETE', '/decisions/' + id)).message); go('#/decisions'); } catch (e) { toast(e.message, 'err'); } } });
  $$('[data-delrev]').forEach((b) => b.addEventListener('click', async () => { if (await confirmDialog('Delete this review?', 'The original decision stays. Only this review is removed.')) { try { toast((await api('DELETE', '/reviews/' + b.dataset.delrev)).message); decisionDetail(main, id); } catch (e) { toast(e.message, 'err'); } } }));
}

/* ---------- review form (new with blind step, or edit) ---------- */
export async function reviewForm(main, id, editReviewId) {
  const P = await getPrompts(); const rprompts = P.prompts.filter((p) => p.stage === 'review'); let v = {}, d;
  if (editReviewId) { v = (await api('GET', '/reviews/' + editReviewId)).review; d = (await api('GET', '/decisions/' + v.decision_id)).decision; id = d.id; } else d = (await api('GET', '/decisions/' + id)).decision;
  const rf = (k) => v.reflections?.find((x) => x.prompt_key === k)?.answer || '';
  const radio = (name, val, opts) => html`<div class="scale" role="radiogroup">${opts.map(([k, l]) => html`<label class="pill"><input type="radio" name="${name}" value="${k}" ${val === k ? raw('checked') : ''}><span style="width:auto;padding:0 .9rem">${l}</span></label>`)}</div>`;
  function blind() {
    main.innerHTML = html`<p><a href="#/decisions/${d.id}">&larr; Back</a></p><div class="card" style="max-width:640px"><h1>Before you look back</h1><p><b>${d.title}</b> &middot; decided ${fdate(d.decision_date)}</p>
      <p class="muted">Memory changes once we know the result. Write what you remember about why you decided. Your original notes stay hidden until you continue.</p>
      <label class="f" for="recall">In your own words: why did you decide this, and what did you expect?<textarea id="recall" rows="5" placeholder="What I remember..."></textarea></label>
      <div class="row"><button class="btn primary" id="go">Reveal my original notes</button><button class="btn ghost" id="skip">Skip this step</button></div></div>`.__raw;
    $('#go').addEventListener('click', () => full($('#recall').value.trim())); $('#skip').addEventListener('click', () => full(''));
  }
  function full(recalled) {
    main.innerHTML = html`<p><a href="#/decisions/${d.id}">&larr; Back</a></p><div class="pagehead"><div><h1>${editReviewId ? 'Edit review' : 'Record the outcome'}</h1><p class="muted">${d.title}</p></div></div>
    <section class="sealed"><span class="stamp">&#128274; Your original notes &middot; ${fdate(d.decision_date)}</span><dl style="margin:0"><dt>Why you decided</dt><dd>${nl(d.reasons)}</dd><dt>You expected</dt><dd>${nl(d.expected_outcome)}</dd></dl>
      <div class="row" style="margin-top:.8rem"><span class="small">Confidence then ${dots(d.confidence, 'Confidence')}</span></div>
      ${(recalled || v.recalled_reasoning) ? html`<dl style="margin:1rem 0 0;border-top:1px dashed var(--line)"><dt>What you remembered just now</dt><dd>${nl(recalled || v.recalled_reasoning)}</dd></dl>` : ''}</section>
    <form class="card" id="rf" novalidate><h2>What happened?</h2>
      ${field('Review date', 'review_date', { type: 'date', req: true, value: v.review_date || localToday() })}
      ${field('Actual outcome', 'actual_outcome', { req: true, rows: 4, value: v.actual_outcome, hint: 'Describe what really happened, with facts.' })}
      <div class="fieldset" style="margin-bottom:1rem"><div style="font-weight:600">How did it compare with what you expected? <span class="req">*</span></div>${radio('match', v.match, [['matched', 'Matched'], ['partial', 'Partly matched'], ['not_matched', 'Did not match']])}</div>
      ${field('What did you learn?', 'lessons', { req: true, rows: 3, value: v.lessons, hint: 'What would you do the same? What would you change?' })}
      <div class="fieldset" style="margin-bottom:1rem"><div style="font-weight:600">Were your original assumptions correct?</div>${radio('assumptions_correct', v.assumptions_correct, [['yes', 'Yes'], ['partly', 'Partly'], ['no', 'No']])}</div>
      ${scale('Judge the process, not the result: how good was your thinking at the time?', 'process_rating', v.process_rating, 'Weak', 'Strong', 'A good process can still have a bad outcome, and luck can hide a weak process.')}
      ${field('Factors that affected the result', 'factors', { rows: 2, value: v.factors, hint: 'Optional.' })}${field('Other observations', 'observations', { rows: 2, value: v.observations, hint: 'Optional.' })}
      <p class="note small">${P.disclaimer}</p>${rprompts.map((p) => promptBox(p, rf(p.key)))}
      <div class="row end"><a class="btn ghost" href="#/decisions/${d.id}">Cancel</a><button class="btn primary" type="submit">${editReviewId ? 'Save changes' : 'Save review'}</button></div></form>`.__raw;
    const form = $('#rf');
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const g = (n) => form.elements[n].value.trim(); const sel = (n) => form.querySelector(`input[name="${n}"]:checked`)?.value || null; const pr = form.querySelector('input[name="process_rating"]:checked');
      const body = { review_date: g('review_date'), actual_outcome: g('actual_outcome'), match: sel('match'), lessons: g('lessons'), assumptions_correct: sel('assumptions_correct'), factors: g('factors'), observations: g('observations'),
        process_rating: pr ? +pr.value : null, reflections: $$('[name^="refl_"]', form).map((t) => ({ prompt_key: t.name.slice(5), answer: t.value.trim() })) };
      if (!editReviewId) body.recalled_reasoning = recalled;
      const fields = {}; if (!body.actual_outcome) fields.actual_outcome = 'Describe what happened.'; if (!body.match) fields.match = 'Choose how it compared.'; if (!body.lessons) fields.lessons = 'Write at least one lesson.';
      if (Object.keys(fields).length) { const m = $$('.fieldset', form)[0]; if (fields.match && m) { m.classList.add('invalid'); } return showErrors(form, { message: 'Please fill in the highlighted fields.', fields }); }
      await submitLock($('button[type=submit]', form), async () => { try { const r = editReviewId ? await api('PUT', '/reviews/' + editReviewId, body) : await api('POST', `/decisions/${id}/reviews`, body); toast(r.message); go('#/decisions/' + d.id); } catch (err) { showErrors(form, err); } });
    });
  }
  editReviewId ? full('') : blind();
}

/* ---------- six-month analysis ---------- */
export async function sixMonth(main) {
  const s = await api('GET', '/six-month');
  const card = (x) => html`<li class="item"><div style="flex:1;min-width:240px"><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta"><span class="chip">${x.category}</span><span class="muted small">Decided ${fdate(x.decision_date)}</span><span class="small muted">Confidence ${dots(x.confidence, 'Confidence')}</span></div></div></li>`;
  main.innerHTML = html`<div class="pagehead"><div><h1>Six-month review</h1><p class="muted">Decisions that have reached six months, and what happened to them. Today: ${fdate(s.today)}.</p></div></div>
  <p class="note">${s.note}</p>
  <div class="card"><h2>Ready for review (${s.needs_review.length})</h2>${s.needs_review.length ? html`<ul class="list">${s.needs_review.map((x) => html`<li class="item"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta"><span class="chip">${x.category}</span><span class="muted small">Six months reached ${fdate(x.six_month_date)}</span><span class="badge notdue">Outcome not recorded yet</span></div><p class="small muted" style="margin:.4rem 0 0">You expected: ${x.expected_outcome}</p></div><a class="btn primary" href="#/decisions/${x.id}/review">Record outcome</a></li>`)}</ul>` : html`<div class="empty"><h3>Nothing waiting</h3><p>Every decision that reached six months has an outcome.</p></div>`}</div>
  <div class="card"><h2>Analysed (${s.analyzed.length})</h2>${s.analyzed.length ? html`<ul class="list">${s.analyzed.map((x) => html`<li class="item" style="display:block"><div class="row between"><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="row">${matchBadge(x.match)}<span class="small">Confidence ${dots(x.confidence, 'Confidence')}</span></div></div>
    <div class="versus" style="margin:.7rem 0"><div class="then"><h4>You expected</h4>${nl(x.expected_outcome)}</div><div class="now"><h4>What happened</h4>${nl(x.actual_outcome)}</div></div><p class="small" style="margin:0"><b>Lesson:</b> ${x.lessons}</p></li>`)}</ul>` : html`<div class="empty"><h3>No analysed decisions yet</h3><p>Once you review a decision that has reached six months, it appears here.</p></div>`}</div>
  <div class="card"><h2>Coming up (${s.upcoming.length})</h2>${s.upcoming.length ? html`<ul class="list">${s.upcoming.slice(0, 12).map((x) => html`<li class="item"><div><a class="title" href="#/decisions/${x.id}">${x.title}</a><div class="meta"><span class="muted small">Six-month mark ${fdate(x.six_month_date)}</span></div></div><span class="badge notdue">${x.days_left} days left</span></li>`)}</ul>` : html`<p class="muted">Nothing upcoming.</p>`}</div>
  <div class="card"><h2>Timeline</h2>${s.timeline.length ? html`<ol class="tl" style="padding-left:1.1rem">${s.timeline.map((x) => html`<li class="${({ 'Not Yet Due': 'notdue', Due: 'due', Overdue: 'overdue', Completed: 'done' })[x.status]}"><span class="small muted">${fdate(x.decision_date)}</span> &middot; <a href="#/decisions/${x.id}">${x.title}</a> ${statusBadge(x.status)} ${matchBadge(x.match)}</li>`)}</ol>` : html`<p class="muted">Your timeline appears here once you record decisions.</p>`}</div>`.__raw;
}

/* ---------- reports ---------- */
let charts = [];
export async function reports(main) {
  const r = await api('GET', '/reports'); charts.forEach((c) => c.destroy()); charts = [];
  const css = getComputedStyle(document.documentElement); const col = (v) => css.getPropertyValue(v).trim();
  main.innerHTML = html`<div class="pagehead"><div><h1>Analytics</h1><p class="muted">A summary of your reviewed decisions and the patterns in them.</p></div></div>
  <div class="grid g4" style="margin-bottom:1rem"><div class="card stat" style="margin:0"><b>${r.total}</b><span>Decisions</span></div><div class="card stat good" style="margin:0"><b>${r.reviewed}</b><span>Reviewed</span></div><div class="card stat" style="margin:0"><b>${r.pending}</b><span>Pending review</span></div>
    <div class="card stat" style="margin:0"><b>${r.reviewed ? Math.round((r.outcomes.matched / r.reviewed) * 100) + '%' : '-'}</b><span>Matched expectations</span></div></div>
  <div class="card"><h2>What your data suggests</h2>${r.insights.length ? r.insights.map((i) => html`<div class="insight"><p><b>${i.text}</b></p><p class="small muted">${i.hint}</p></div>`) : html`<p class="muted">Insights appear after you have reviewed a few decisions (at least three in a group). Keep going.</p>`}
    <p class="note small">${r.note} These are simple counts, not AI predictions or a psychological assessment.</p></div>
  ${r.reviewed ? html`<div class="grid g2"><div class="card"><h2>Outcomes</h2><div class="chartbox"><canvas id="c1" role="img" aria-label="Outcome breakdown chart"></canvas></div></div>
  <div class="card"><h2>Does confidence predict results?</h2><p class="small muted">Share of decisions that matched expectations, by the confidence you gave.</p><div class="chartbox"><canvas id="c2" role="img" aria-label="Match rate by confidence chart"></canvas></div></div>
  <div class="card"><h2>By category</h2><div class="chartbox"><canvas id="c3" role="img" aria-label="Outcomes by category chart"></canvas></div></div>
  <div class="card"><h2>Decisions over time</h2><div class="chartbox"><canvas id="c4" role="img" aria-label="Decisions per month chart"></canvas></div></div></div>
  <div class="grid g2"><div class="card"><h2>Process vs. outcome</h2><p class="small muted">You rate your process in each review. Good outcomes can come from luck, and bad ones from bad luck.</p><div class="quad">
    <div><b>${r.quadrants.skill}</b>Strong process, good result</div><div><b>${r.quadrants.unlucky}</b>Strong process, disappointing result</div><div><b>${r.quadrants.lucky}</b>Weaker process, good result</div><div><b>${r.quadrants.learn}</b>Weaker process, disappointing result</div></div></div>
  <div class="card"><h2>Mood when deciding</h2>${r.moods.length ? html`<div class="tablewrap"><table><thead><tr><th>Mood</th><th>Reviewed</th><th>Matched</th></tr></thead><tbody>${r.moods.map((m) => html`<tr><td>${MOODS[m.mood]}</td><td>${m.n}</td><td>${m.match_rate}%</td></tr>`)}</tbody></table></div>` : html`<p class="muted">Add your mood when recording decisions to see this.</p>`}</div></div>` : html`<div class="card empty"><h3>No reviewed decisions yet</h3><p>Charts appear after your first review.</p><a class="btn primary" href="#/analysis">Go to six-month review</a></div>`}`.__raw;
  if (!r.reviewed || typeof Chart === 'undefined') return;
  Chart.defaults.color = col('--muted'); Chart.defaults.font.family = css.getPropertyValue('--font'); Chart.defaults.borderColor = col('--line');
  const C = { matched: col('--ok'), partial: col('--warn'), not_matched: col('--info') }, mk = (id, cfg) => charts.push(new Chart($('#' + id), { ...cfg, options: { maintainAspectRatio: false, responsive: true, ...cfg.options } }));
  mk('c1', { type: 'doughnut', data: { labels: ['Matched', 'Partly matched', 'Did not match'], datasets: [{ data: [r.outcomes.matched, r.outcomes.partial, r.outcomes.not_matched], backgroundColor: [C.matched, C.partial, C.not_matched], borderWidth: 0 }] }, options: { plugins: { legend: { position: 'bottom' } } } });
  mk('c2', { type: 'bar', data: { labels: r.calibration.map((c) => `Confidence ${c.confidence} (n=${c.n})`), datasets: [{ label: '% matched', data: r.calibration.map((c) => c.match_rate), backgroundColor: col('--primary') }] }, options: { scales: { y: { min: 0, max: 100, ticks: { callback: (v) => v + '%' } } }, plugins: { legend: { display: false } } } });
  mk('c3', { type: 'bar', data: { labels: r.by_category.map((c) => c.category), datasets: [['matched', 'Matched'], ['partial', 'Partly matched'], ['not_matched', 'Did not match']].map(([k, l]) => ({ label: l, data: r.by_category.map((c) => c[k]), backgroundColor: C[k] })) }, options: { scales: { x: { stacked: true }, y: { stacked: true, ticks: { precision: 0 } } }, plugins: { legend: { position: 'bottom' } } } });
  mk('c4', { type: 'line', data: { labels: r.monthly.map((m) => m.month), datasets: [{ label: 'Decisions', data: r.monthly.map((m) => m.count), borderColor: col('--primary'), backgroundColor: col('--primary'), tension: .3 }] }, options: { scales: { y: { ticks: { precision: 0 }, beginAtZero: true } }, plugins: { legend: { display: false } } } });
}

/* ---------- account ---------- */
export async function account(main) {
  main.innerHTML = html`<div class="pagehead"><div><h1>Account</h1><p class="muted">Your profile, your data, your privacy.</p></div></div>
  <form class="card" id="pf" novalidate><h2>Profile</h2>${field('Name', 'name', { req: true, value: state.user.name })}${field('Email', 'email', { type: 'email', req: true, value: state.user.email })}
    ${field('Current password', 'current_password', { type: 'password', hint: 'Only needed if you change your email.' })}<button class="btn primary" type="submit">Save profile</button></form>
  <div class="card"><h2>Your data</h2><p class="muted">Everything is stored in one file on this computer. Download a copy any time.</p><div class="row"><a class="btn" href="/api/export?format=json" download>Download everything (JSON)</a><a class="btn" href="/api/export?format=csv" download>Download decisions (CSV for Excel)</a></div></div>
  <div class="card"><h2>Sample data</h2><p class="muted">Load realistic example decisions to explore the app, then remove them when you are done.</p><div class="row"><button class="btn" id="ls">Load sample data</button><button class="btn dangerline" id="rs">Remove sample data</button></div></div>
  ${state.config.demo ? html`<div class="card"><h2>Demo tools</h2><p class="muted">Presentation only. Pretend time has passed to see reviews become due. Today in the app: <b id="appdate">${fdate(state.config.today)}</b></p><div class="row"><button class="btn" data-shift="30">+1 month</button><button class="btn" data-shift="183">+6 months</button><button class="btn" data-shift="-30">-1 month</button><button class="btn ghost" data-shift="0">Back to real date</button></div></div>` : ''}`.__raw;
  const f = $('#pf');
  f.addEventListener('submit', async (e) => { e.preventDefault(); await submitLock($('button', f), async () => { try { const r = await api('PUT', '/auth/profile', { name: f.elements.name.value, email: f.elements.email.value, current_password: f.elements.current_password.value }); state.user = r.user; toast(r.message); window.dispatchEvent(new Event('profile')); f.elements.current_password.value = ''; } catch (err) { showErrors(f, err); } }); });
  $('#ls').addEventListener('click', async () => { try { toast((await api('POST', '/sample')).message); } catch (e) { toast(e.message, 'err'); } });
  $('#rs').addEventListener('click', async () => { if (await confirmDialog('Remove sample data?', 'Only sample decisions are removed.', 'Remove')) toast((await api('DELETE', '/sample')).message); });
  $$('[data-shift]').forEach((b) => b.addEventListener('click', async () => { try { const n = +b.dataset.shift; const r = await api('POST', '/demo/shift', n === 0 ? { days: 0, reset: true } : { days: n }); state.config.today = r.today; $('#appdate').textContent = fdate(r.today); toast(r.message); } catch (e) { toast(e.message, 'err'); } }));
}
