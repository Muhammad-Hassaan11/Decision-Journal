// App shell: theme, session check, router.
import { html, $, $$, api, toast } from './lib.js';
import * as V from './views.js';

const ICON = { home: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  cal: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' };
const NAV = [['#/', 'Dashboard', 'home'], ['#/decisions', 'Decisions', 'list'], ['#/analysis', 'Six-month', 'cal'], ['#/reports', 'Reports', 'chart'], ['#/account', 'Account', 'user']];
const root = $('#root');
const theme = { get: () => localStorage.getItem('dj_theme'), set(t) { try { localStorage.setItem('dj_theme', t); } catch {} document.documentElement.dataset.theme = t; } };
try { if (theme.get()) document.documentElement.dataset.theme = theme.get(); } catch {}

function shell() {
  root.innerHTML = html`<div class="shell"><aside class="side"><a class="brand" href="#/"><span class="logo"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span>Decision Journal</a>
    <a class="btn primary sidebtns" href="#/decisions/new" style="justify-content:center">+ New decision</a>
    <nav class="nav" aria-label="Main">${NAV.map(([h, l, i]) => html`<a href="${h}" data-nav="${h}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[i]}"/></svg>${l}</a>`)}</nav><div class="grow"></div>
    <div class="me sidebtns" id="me"></div><div class="row sidebtns"><button class="btn" id="theme" aria-label="Switch light or dark theme">Light / dark</button><button class="btn" id="logout">Log out</button></div></aside>
    <div><div class="topbar"><b>Decision Journal</b><div class="row"><button class="btn" id="theme2" aria-label="Switch theme">Theme</button><button class="btn" id="logout2">Log out</button></div></div><main id="main" tabindex="-1"></main></div></div>`.__raw;
  const dark = () => (document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches));
  for (const id of ['#theme', '#theme2']) $(id).addEventListener('click', () => { theme.set(dark() ? 'light' : 'dark'); route(); });
  for (const id of ['#logout', '#logout2']) $(id).addEventListener('click', async () => { try { await api('POST', '/auth/logout'); } catch {} V.state.user = null; toast('You have been logged out.'); location.hash = '#/login'; route(); });
  updateMe();
}
const updateMe = () => { const m = $('#me'); if (m) m.textContent = `${V.state.user.name} \u00b7 ${V.state.user.email}`; };
window.addEventListener('profile', updateMe);
window.addEventListener('authed', () => { location.hash = '#/'; route(); });
window.addEventListener('session-ended', () => { if (V.state.user) { V.state.user = null; toast('Your session has ended. Please log in again.', 'err'); location.hash = '#/login'; route(); } });

const ROUTES = [[/^\/$/, (m) => V.dashboard(m)], [/^\/decisions$/, (m) => V.decisions(m)], [/^\/decisions\/new$/, (m) => V.decisionForm(m)],
  [/^\/decisions\/(\d+)$/, (m, id) => V.decisionDetail(m, id)], [/^\/decisions\/(\d+)\/edit$/, (m, id) => V.decisionForm(m, id)], [/^\/decisions\/(\d+)\/review$/, (m, id) => V.reviewForm(m, id)],
  [/^\/reviews\/(\d+)\/edit$/, (m, id) => V.reviewForm(m, null, id)], [/^\/analysis$/, (m) => V.sixMonth(m)], [/^\/reports$/, (m) => V.reports(m)], [/^\/account$/, (m) => V.account(m)]];

let seq = 0;
async function route() {
  const my = ++seq, path = location.hash.replace(/^#/, '') || '/';
  if (!V.state.user) { if (path === '/register') V.authView(root, 'register'); else { if (path !== '/login') history.replaceState(null, '', '#/login'); V.authView(root, 'login'); } return; }
  if (path === '/login' || path === '/register') { location.hash = '#/'; return; }
  if (!$('#main')) shell();
  const main = $('#main'); $$('[data-nav]').forEach((a) => { const h = a.dataset.nav; if (h === '#/' ? path === '/' : path.startsWith(h.slice(1))) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  main.innerHTML = '<div class="loading">Loading...</div>';
  for (const [re, fn] of ROUTES) { const m = path.match(re); if (!m) continue;
    try { await fn(main, m[1]); if (my === seq) { document.title = (main.querySelector('h1')?.textContent || 'Decision Journal') + ' \u00b7 Decision Journal'; scrollTo({ top: 0 }); } }
    catch (e) { if (my === seq && V.state.user) main.innerHTML = html`<div class="card empty"><h3>${e.status === 404 ? 'We could not find that' : 'Something went wrong'}</h3><p>${e.message}</p><div class="row" style="justify-content:center"><a class="btn" href="#/">Go to dashboard</a>${e.status === 404 ? '' : html`<button class="btn primary" id="retry">Try again</button>`}</div></div>`.__raw; $('#retry')?.addEventListener('click', route); }
    return; }
  main.innerHTML = html`<div class="card empty"><h3>Page not found</h3><a class="btn" href="#/">Go to dashboard</a></div>`.__raw;
}
window.addEventListener('hashchange', route);
(async () => {
  try { V.state.config = await api('GET', '/config'); } catch {}
  try { V.state.user = (await api('GET', '/auth/me')).user; } catch {}
  route();
})();
