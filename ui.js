export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

let toastTimer = 0;

export function status(text, tone = '') {
  const toast = $('status');
  toast.textContent = text;
  toast.className = `toast show ${tone}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = `toast ${tone}`; }, tone === 'bad' ? 6000 : 3200);
}

let sheetReturn = null;
let sheetClosed = null;
let pendingClose = 0;
let sheetView = null;
let onSheetChange = () => {};

// `view` names a sheet the popup can reopen later
export const watchSheet = (fn) => { onSheetChange = fn; };

// one sheet at a time: opening another swaps its content in place. Resolves with the close answer.
export function openSheet({ view = null, title, text = '', body = [], actions = [], tall = false, focus = null }) {
  const wasOpen = sheetIsOpen() || Boolean(pendingClose);
  if (view || !wasOpen) sheetView = view;
  clearTimeout(pendingClose);
  pendingClose = 0;
  if (sheetClosed) {
    const done = sheetClosed;
    sheetClosed = null;
    done(false);
  }
  $('sheet-title').textContent = title;
  $('sheet-text').textContent = text;
  $('sheet-text').hidden = !text;
  $('sheet-body').replaceChildren(...body);
  $('sheet-actions').replaceChildren(...actions);
  $('sheet').classList.toggle('tall', tall);
  if (!wasOpen || !sheetReturn) sheetReturn = document.activeElement;
  $('sheet').inert = false;
  $('view-moodle').inert = true;
  $('foot').inert = true;
  document.querySelector('.app').classList.remove('sheet-closing');
  document.querySelector('.app').classList.add('sheet-open');
  // without preventScroll, focusing inside the sliding sheet scrolls the whole popup behind it
  (focus || actions[0] || $('sheet-close')).focus({ preventScroll: true });
  onSheetChange(sheetView);
  return new Promise((resolve) => { sheetClosed = resolve; });
}

// resolves right away; only the slide-down waits, so a sheet opened next replaces this one in place
export function closeSheet(answer = false) {
  if ($('sheet').inert) return;
  const done = sheetClosed;
  sheetClosed = null;
  $('sheet').inert = true;
  $('view-moodle').inert = false;
  $('foot').inert = false;
  if (sheetReturn && sheetReturn.isConnected) sheetReturn.focus({ preventScroll: true });
  document.querySelector('.app').classList.add('sheet-closing');
  sheetView = null;
  onSheetChange(null);
  pendingClose = setTimeout(() => {
    pendingClose = 0;
    document.querySelector('.app').classList.remove('sheet-open', 'sheet-closing');
  }, 60);
  if (done) done(answer);
}

export function sheetIsOpen() {
  return !$('sheet').inert;
}

$('sheet-close').addEventListener('click', () => closeSheet(false));
$('scrim').addEventListener('click', () => closeSheet(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetIsOpen()) {
    e.preventDefault();
    closeSheet(false);
  }
});

/** asks inside a sheet. Live sites always ask; `always` asks everywhere, for things that are hard to undo. */
export function confirmAction(env, title, { always = false, text, yes = 'Do it' } = {}) {
  if (!always && env !== 'live') return Promise.resolve(true);
  const ok = el('button', { className: 'primary', id: 'confirm-yes', textContent: yes });
  const no = el('button', { className: 'outline', id: 'confirm-no', textContent: 'Cancel' });
  ok.addEventListener('click', () => closeSheet(true));
  no.addEventListener('click', () => closeSheet(false));
  const why = text || (env === 'live' ? 'This is the live site. Real users will see the change.' : '');
  return openSheet({ title, text: why, actions: [ok, no] });
}

export function note(text) {
  return el('p', { className: 'note', textContent: text });
}

export function shortRelease(release) {
  return String(release).replace(/\s*\(Build:.*\)\s*$/, '');
}
