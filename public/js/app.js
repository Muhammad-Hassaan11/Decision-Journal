// App shell: theme, session check, sidebar + top navigation, router.
import { html, $, $$, api, toast, icon, fdate } from './lib.js';
import * as V from './views.js';

const NAV = [['#/', 'Overview', 'home'], ['#/decisions', 'My Decisions', 'list'], ['#/decisions/new', 'New Decision', 'plus', 'hide-sm'], ['#/reviews', 'Reviews', 'clock'],
  ['#/reports', 'Analytics', 'chart'], ['#/analysis', 'Reports', 'file', 'hide-sm'], ['#/account', 'Settings', 'settings', 'hide-sm']];
const root = $('#root');
const theme = { get: () => localStorage.getItem('dj_theme'), set(t) { try { localStorage.setItem('dj_theme', t); } catch {} document.documentElement.dataset.theme = t; } };
try { if (theme.get()) document.documentElement.dataset.theme = theme.get(); } catch {}
const initials = (n = '') => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
const dark = () => (document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches));

function shell() {
  root.innerHTML = html`<div class="shell"><aside class="side"><a class="brand" href="#/"><span class="logo"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span>Decision Journal</a>
    <div class="eyebrow navlabel">Workspace</div>
    <nav class="nav" aria-label="Main">${NAV.map(([h, l, i, cls]) => html`<a href="${h}" data-nav="${h}" class="${cls || ''}">${icon(i)}<span>${l}</span>${h === '#/reviews' ? html`<span class="count" id="navcount" hidden></span>` : ''}</a>`)}</nav><div class="grow"></div>
    <div id="adminnav"></div>
    <div class="profile"><span class="avatar" id="av1"></span><div class="who"><b id="meName"></b><span id="meMail"></span></div></div>
    <div class="me" id="me"></div><div class="row sidebtns" hidden><button class="btn" id="logout">Log out</button></div></aside>
    <div class="content"><header class="topnav"><nav class="crumbs" id="crumbs" aria-label="Breadcrumb"></nav><div class="spacer"></div>
      <form class="search" id="gsearch" role="search">${icon('search')}<input type="search" name="q" placeholder="Search decisions" aria-label="Search decisions"><kbd>/</kbd></form>
      <div class="menuwrap"><button class="iconbtn" id="bell" aria-label="Notifications" aria-haspopup="true" aria-expanded="false">${icon('bell')}<span class="pip" id="pip" hidden></span></button><div class="menu" id="bellmenu" role="menu"></div></div>
      <button class="iconbtn" id="theme" aria-label="Switch light or dark theme">${icon('moon')}</button>
      <div class="menuwrap"><button class="userbtn" id="userbtn" aria-label="Account menu" aria-haspopup="true" aria-expanded="false"><span class="avatar" id="av2"></span></button>
        <div class="menu" id="usermenu" role="menu"><div class="mhead"><b id="mName" style="display:block;font-size:.88rem"></b><span class="muted small" id="mMail"></span></div>
          <a href="#/account" role="menuitem">${icon('settings')}Settings</a><button id="theme2" role="menuitem">${icon('moon')}Switch theme</button><button id="logout2" role="menuitem">${icon('logout')}Log out</button></div></div>
    </header><main id="main" tabindex="-1"></main></div></div>`.__raw;
  for (const id of ['#theme', '#theme2']) $(id).addEventListener('click', () => { theme.set(dark() ? 'light' : 'dark'); route(); });
  for (const id of ['#logout', '#logout2']) $(id).addEventListener('click', async () => { try { await api('POST', '/auth/logout'); } catch {} V.state.user = null; toast('You have been logged out.'); location.hash = '#/login'; route(); });
  const menus = [['#bell', '#bellmenu'], ['#userbtn', '#usermenu']];
  for (const [b, m] of menus) $(b).addEventListener('click', (e) => { e.stopPropagation(); const open = !$(m).classList.contains('open'); closeMenus(); if (open) { $(m).classList.add('open'); $(b).setAttribute('aria-expanded', 'true'); if (b === '#bell') loadNotes(); } });
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenus(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#gsearch input')?.focus(); } });
  $('#gsearch').addEventListener('submit', (e) => { e.preventDefault(); const q = e.target.elements.q.value.trim(); V.state.pendingSearch = q; e.target.reset(); if (location.hash === '#/decisions') route(); else location.hash = '#/decisions'; });
  updateMe(); refreshNotes();
}
function adminNav() { const el = $('#adminnav'); if (!el) return; el.innerHTML = V.state.user?.role === 'admin' ? html`<div class="eyebrow navlabel" style="margin:0 0 .5rem">Administration</div><nav class="nav" aria-label="Admin"><a href="#/admin" data-nav="#/admin">${icon('shield')}<span>Admin</span></a></nav>`.__raw : ''; }
const closeMenus = () => $$('.menu.open').forEach((m) => { m.classList.remove('open'); m.previousElementSibling?.setAttribute('aria-expanded', 'false'); });
let notes = [], notesAt = 0;
async function refreshNotes(force) {
  if (!force && Date.now() - notesAt < 60000) return paintNotes();
  notesAt = Date.now();
  try { const d = await api('GET', '/dashboard'); notes = d.attention || []; } catch { notes = []; }
  paintNotes();
}
function paintNotes() {
  const c = $('#navcount'), pip = $('#pip'); if (!c) return;
  const over = notes.filter((n) => n.status === 'Overdue').length;
  c.hidden = !notes.length; c.textContent = notes.length; c.classList.toggle('warn', !over); pip.hidden = !notes.length;
}
async function loadNotes() {
  await refreshNotes(true);
  $('#bellmenu').innerHTML = html`<div class="mhead"><b style="font-size:.88rem">Review reminders</b></div>${notes.length ? notes.map((n) => html`<a class="nitem" href="#/decisions/${n.id}/review">${n.title}<span>${n.status === 'Overdue' ? `Overdue by ${n.days_overdue} day${n.days_overdue === 1 ? '' : 's'}` : 'Due today'} &middot; review date ${fdate(n.review_date)}</span></a>`) : html`<div class="mempty">You are all caught up. No reviews are waiting.</div>`}
    <a href="#/reviews" style="border-top:1px solid var(--line);border-radius:0;margin-top:.3rem;color:var(--primary);font-weight:550">See all reviews</a>`.__raw;
}
const updateMe = () => { const u = V.state.user; if (!u || !$('#me')) return; adminNav();
  $('#me').textContent = `${u.name} · ${u.email}`; for (const id of ['#av1', '#av2']) $(id).textContent = initials(u.name);
  $('#meName').textContent = u.name; $('#mName').textContent = u.name; $('#meMail').textContent = u.email; $('#mMail').textContent = u.email; };

const TITLES = [[/^\/$/, ['Overview']], [/^\/decisions$/, ['My Decisions']], [/^\/decisions\/new$/, ['My Decisions', 'New decision']], [/^\/decisions\/\d+$/, ['My Decisions', 'Decision']],
  [/^\/decisions\/\d+\/edit$/, ['My Decisions', 'Edit']], [/^\/decisions\/\d+\/review$/, ['Reviews', 'Review']], [/^\/reviews\/\d+\/edit$/, ['Reviews', 'Edit review']], [/^\/reviews$/, ['Reviews']],
  [/^\/admin$/, ['Admin portal']], [/^\/analysis$/, ['Reports', 'Six-month analysis']], [/^\/reports$/, ['Analytics']], [/^\/account$/, ['Settings']]];
const LINKS = { 'My Decisions': '#/decisions', Reviews: '#/reviews', Reports: '#/analysis' };
function crumbs(path) {
  const t = (TITLES.find(([re]) => re.test(path)) || [, ['Page']])[1];
  $('#crumbs').innerHTML = html`${t.map((x, i) => (i === t.length - 1 ? html`<b>${x}</b>` : html`<a href="${LINKS[x] || '#/'}">${x}</a>${icon('chev')}`))}`.__raw;
}

window.addEventListener('profile', updateMe);
window.addEventListener('data-changed', () => { notesAt = 0; refreshNotes(true); });
window.addEventListener('authed', () => { location.hash = '#/'; route(); });
window.addEventListener('session-ended', () => { if (V.state.user) { V.state.user = null; toast('Your session has ended. Please log in again.', 'err'); location.hash = '#/login'; route(); } });

const ROUTES = [[/^\/$/, (m) => V.dashboard(m)], [/^\/decisions$/, (m) => V.decisions(m)], [/^\/decisions\/new$/, (m) => V.decisionForm(m)],
  [/^\/decisions\/(\d+)$/, (m, id) => V.decisionDetail(m, id)], [/^\/decisions\/(\d+)\/edit$/, (m, id) => V.decisionForm(m, id)], [/^\/decisions\/(\d+)\/review$/, (m, id) => V.reviewForm(m, id)],
  [/^\/reviews\/(\d+)\/edit$/, (m, id) => V.reviewForm(m, null, id)], [/^\/reviews$/, (m) => V.reviews(m)], [/^\/admin$/, (m) => V.admin(m)], [/^\/analysis$/, (m) => V.sixMonth(m)], [/^\/reports$/, (m) => V.reports(m)], [/^\/account$/, (m) => V.account(m)]];

let seq = 0;
async function route() {
  const my = ++seq, path = location.hash.replace(/^#/, '') || '/';
  if (!V.state.user) { if (path === '/register' || path === '/forgot') V.authView(root, path.slice(1)); else { if (path !== '/login') history.replaceState(null, '', '#/login'); V.authView(root, 'login'); } return; }
  if (path === '/login' || path === '/register' || path === '/forgot') { location.hash = '#/'; return; }
  if (!$('#main')) shell();
  closeMenus(); crumbs(path); refreshNotes();
  const main = $('#main'); $$('[data-nav]').forEach((a) => { const h = a.dataset.nav.slice(1);
    const on = h === '/' ? path === '/' : h === '/decisions' ? path === '/decisions' || /^\/decisions\/\d+(\/edit)?$/.test(path) : h === '/reviews' ? path === '/reviews' || /review/.test(path) : path.startsWith(h);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  main.innerHTML = '<div class="loading">Loading...</div>';
  for (const [re, fn] of ROUTES) { const m = path.match(re); if (!m) continue;
    try { await fn(main, m[1]); if (my === seq) { document.title = (main.querySelector('h1')?.textContent || 'Decision Journal') + ' · Decision Journal'; scrollTo({ top: 0 }); } }
    catch (e) { if (my === seq && V.state.user) main.innerHTML = html`<div class="card empty"><div class="ico">${icon('alert')}</div><h3>${e.status === 404 ? 'We could not find that' : 'Something went wrong'}</h3><p>${e.message}</p><div class="row" style="justify-content:center"><a class="btn" href="#/">Go to overview</a>${e.status === 404 ? '' : html`<button class="btn primary" id="retry">Try again</button>`}</div></div>`.__raw; $('#retry')?.addEventListener('click', route); }
    return; }
  main.innerHTML = html`<div class="card empty"><div class="ico">${icon('alert')}</div><h3>Page not found</h3><a class="btn" href="#/">Go to overview</a></div>`.__raw;
}
window.addEventListener('hashchange', route);
(async () => {
  try { V.state.config = await api('GET', '/config'); } catch {}
  try { V.state.user = (await api('GET', '/auth/me')).user; } catch {}
  route();
})();
