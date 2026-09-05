// no chrome.* or network in here, so the tests run it in node

// match braces, not a regex: M.cfg values can contain braces and semicolons
export function parseCfg(text) {
  if (typeof text !== 'string') return null;
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      try {
        return JSON.parse(text.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

function numberAfter(classes, prefix) {
  for (const c of classes) {
    if (c.startsWith(prefix) && /^\d+$/.test(c.slice(prefix.length))) return Number(c.slice(prefix.length));
  }
  return 0;
}

export function pageContext({ cfgText, bodyId = '', bodyClass = '', url = '', hasAdmin = false, canEdit = false, legacyEditUrl = '', pageUserId = 0, hasLogout = false, switchedRole = false, loggedInAs = false, loggedInAsName = '', guest = false }) {
  const cfg = parseCfg(cfgText);
  if (!cfg || typeof cfg.wwwroot !== 'string' || typeof cfg.sesskey !== 'string') return null;
  const wwwroot = cfg.wwwroot.replace(/\/+$/, '');
  // any page can print its own M.cfg, so only trust a wwwroot the tab is actually on
  if (!/^https?:\/\//.test(wwwroot) || !underRoot(url, wwwroot)) return null;
  const classes = bodyClass.split(/\s+/).filter(Boolean);
  const layout = classes.find((c) => c.startsWith('pagelayout-'));
  const pageType = bodyId.replace(/^page-/, '');
  const modMatch = /^mod-([a-z0-9_]+)-/.exec(pageType);
  const siteId = cfg.siteId || 1;
  // Moodle 3.x leaves the course out of M.cfg, and 5.0 and older the user; the body class and user menu still have them
  const courseId = cfg.courseId ?? numberAfter(classes, 'course-');
  const userId = cfg.userId || pageUserId;
  return {
    wwwroot,
    admin: cfg.admin || 'admin',
    sesskey: cfg.sesskey,
    siteId,
    courseId: courseId && courseId !== siteId ? courseId : 0,
    contextId: cfg.contextid || 0,
    courseContextId: cfg.courseContextId || (pageType.startsWith('course-view') ? cfg.contextid : 0) || 0,
    cmid: numberAfter(classes, 'cmid-'),
    categoryId: numberAfter(classes, 'category-'),
    modname: modMatch ? modMatch[1] : '',
    layout: layout ? layout.slice('pagelayout-'.length) : '',
    pageType,
    theme: cfg.theme || '',
    lang: cfg.language || '',
    userId,
    // a guest has a user id and no notloggedin class, so the login page and the guest's
    // "Log in" link (with no "Log out") are what tell them apart from a real account
    signedIn: (Boolean(userId) || hasLogout) && !classes.includes('notloggedin') && bodyId !== 'page-login-index' && !guest,
    editing: classes.includes('editing'),
    developerDebug: cfg.developerdebug === true,
    hasAdmin,
    canEdit,
    legacyEditUrl,
    switchedRole,
    loggedInAs,
    loggedInAsName,
    url
  };
}

// the copyright link on the notifications page: <a href=".../releases" title="2026042004.00">5.2.4 (Build: 20261005)</a>
export function parseRelease(html) {
  const m = /<a[^>]*href="[^"]*[Rr]eleases[^"]*"[^>]*title="(\d{10}(?:\.\d+)?)"[^>]*>([^<]+)<\/a>/.exec(html || '');
  return m ? { version: m[1], release: m[2].trim() } : null;
}

/** when new code is on disk, admin/index.php shows "Moodle <release>" over an upgrade form. */
export function parsePendingUpgrade(html) {
  if (!/name="confirmupgrade"/.test(html || '')) return null;
  const m = /<h2[^>]*>\s*Moodle\s+([^<]+?)\s*<\/h2>/.exec(html);
  return { release: m ? m[1] : '' };
}

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$|\.(test|local|localhost|internal|ddev\.site|lndo\.site)$/;
const STAGING_HOST = /(^|[.-])(dev|develop|staging|stage|stg|test|testing|uat|qa|preview|sandbox|multidev)([.-]|\d|$)/;

// unknown hosts count as live, since debugging left on in production is the costly mistake
export function guessEnv(hostname) {
  const host = String(hostname || '').toLowerCase();
  if (LOCAL_HOST.test(host)) return 'local';
  if (STAGING_HOST.test(host)) return 'staging';
  return 'live';
}

/** is this URL inside the Moodle install at wwwroot (which may live in a subdirectory)? */
export function underRoot(url, wwwroot) {
  return url === wwwroot || String(url).startsWith(`${wwwroot}/`) || String(url).startsWith(`${wwwroot}?`);
}
