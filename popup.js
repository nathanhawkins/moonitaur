import { guessEnv } from './moodle.js';
import { probe, readVersion } from './site.js';
import { $, el, openSheet, shortRelease } from './ui.js';

const VERSION_TTL = 60 * 60 * 1000;
const ENV_LABELS = { local: 'Local site', staging: 'Staging site', live: 'Live site' };
const ICONS = {
  moodle: { path: { 16: 'icons/16.png', 32: 'icons/32.png' }, title: 'Moonitaur: this is a Moodle site' },
  other: { path: { 16: 'icons/off-16.png', 32: 'icons/off-32.png' }, title: 'Moonitaur: not a Moodle page' }
};

const app = {
  tab: null,
  ctx: null,
  site: null,
  navigate(url, newTab) {
    if (newTab) {
      chrome.tabs.create({ url, index: app.tab.index + 1 });
    } else {
      chrome.tabs.update(app.tab.id, { url });
      window.close();
    }
  },
  async saveSite(patch) {
    const { sites = {} } = await chrome.storage.local.get('sites');
    app.site = { ...app.site, ...patch };
    sites[app.ctx.wwwroot] = app.site;
    await chrome.storage.local.set({ sites });
  }
};

let versionInfo = null;

function setBanner(version, title, sub, clickable) {
  $('version').textContent = version;
  $('update-title').textContent = title;
  $('update').textContent = sub;
  $('banner').disabled = !clickable;
}

function renderBanner() {
  const v = versionInfo;
  if (!v) return;
  if (v.state === 'pending') return setBanner('Upgrade waiting', `Moodle ${shortRelease(v.release)}`, 'Finish the upgrade', true);
  if (v.state !== 'ok') return setBanner('Moodle', 'Version hidden', 'Admins only', false);
  setBanner(`Moodle ${shortRelease(v.release)}`, 'Build', buildOf(v.release), false);
}

function buildOf(release) {
  const m = /\(Build:\s*([^)]+)\)/.exec(release);
  return m ? m[1] : '';
}

function showVersionSheet() {
  const v = versionInfo;
  const { ctx } = app;
  if (v.state === 'pending') {
    const finish = el('a', { className: 'primary', href: `${ctx.wwwroot}/${ctx.admin}/index.php`, textContent: 'Finish upgrade' });
    finish.addEventListener('click', (e) => { e.preventDefault(); app.navigate(finish.href, false); });
    return openSheet({
      title: `Moodle ${shortRelease(v.release)}`,
      text: 'The new code is on the server, but the database upgrade has not run yet.',
      actions: [finish]
    });
  }
}

$('banner').addEventListener('click', showVersionSheet);

async function showVersion(force) {
  const key = `version:${app.ctx.wwwroot}`;
  let { [key]: cached } = await chrome.storage.local.get(key);
  if (force || !cached || Date.now() - cached.at > VERSION_TTL) {
    try {
      cached = { at: Date.now(), ...(await readVersion(app.tab.id, app.ctx)) };
      await chrome.storage.local.set({ [key]: cached });
    } catch {
      cached = { state: 'denied' };
    }
  }
  versionInfo = cached;
  renderBanner();
}

function renderEnv() {
  document.body.dataset.env = app.site.env;
  $('env-label').textContent = ENV_LABELS[app.site.env];
}

async function showSiteSheet() {
  const { ctx } = app;
  const pick = el('div', { className: 'segmented', id: 'env-pick', ariaLabel: 'Environment' });
  pick.setAttribute('role', 'radiogroup');
  for (const env of ['local', 'staging', 'live']) {
    const b = el('button', { textContent: ENV_LABELS[env].replace(' site', '') });
    b.dataset.env = env;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(app.site.env === env));
    b.addEventListener('click', async () => {
      await app.saveSite({ env });
      renderEnv();
      for (const other of pick.children) other.setAttribute('aria-checked', String(other === b));
    });
    pick.append(b);
  }

  const notes = el('textarea', { id: 'site-notes', rows: 5, value: app.site.notes || '', placeholder: 'Anything to remember about this site. Only stored in this browser.' });
  notes.addEventListener('change', () => app.saveSite({ notes: notes.value }));

  openSheet({
    title: ctx.wwwroot.replace(/^https?:\/\//, ''),
    tall: true,
    body: [
      el('div', { className: 'stack' }, el('span', { className: 'card-title', textContent: 'Environment' }), pick),
      el('label', { className: 'stack' }, el('span', { className: 'card-title', textContent: 'Notes' }), notes)
    ]
  });
}

$('env-change').addEventListener('click', showSiteSheet);

function showSignedOut() {
  $('view-signedout').hidden = false;
  const login = `${app.ctx.wwwroot}/login/index.php`;
  if (!app.tab.url.startsWith(login)) {
    $('go-login').hidden = false;
    $('go-login').addEventListener('click', () => app.navigate(login, false));
  }
}

function none(reason) {
  $('view-none').hidden = false;
  $('none-reason').textContent = reason;
}

async function init() {
  [app.tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!app.tab || !/^https?:/.test(app.tab.url || '')) return none('This tab is not a web page.');
  try {
    app.ctx = await probe(app.tab.id);
  } catch {
    return none('Chrome does not let extensions read this tab.');
  }
  const icon = app.ctx ? ICONS.moodle : ICONS.other;
  chrome.action.setIcon({ tabId: app.tab.id, path: icon.path }).catch(() => {});
  chrome.action.setTitle({ tabId: app.tab.id, title: icon.title }).catch(() => {});
  if (!app.ctx) return none('This tab is not a Moodle page.');
  const { ctx } = app;

  const { sites = {} } = await chrome.storage.local.get('sites');
  app.site = sites[ctx.wwwroot] || { env: guessEnv(new URL(ctx.wwwroot).hostname) };
  $('host').textContent = ctx.wwwroot.replace(/^https?:\/\//, '');
  renderEnv();
  $('foot').hidden = false;
  if (!ctx.signedIn) return showSignedOut();
  $('view-moodle').hidden = false;
  await showVersion(false);
}

init();
