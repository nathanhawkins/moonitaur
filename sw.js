import { probe } from './site.js';
import { allReverts, applyDue, schedule } from './reverts.js';
import { hostPattern, underRoot } from './moodle.js';

const RETRY_MINUTES = 5;

async function runDueReverts() {
  const now = Date.now();
  let stranded = false;
  for (const [wwwroot, site] of Object.entries(await allReverts())) {
    if (!Object.values(site).some((e) => e.at <= now)) continue;
    let tabs = [];
    try {
      tabs = await chrome.tabs.query({ url: hostPattern(wwwroot) });
    } catch {
      // no access to this host: the popup will catch it up
    }
    let done = false;
    for (const tab of tabs) {
      if (!tab.url || !underRoot(tab.url, wwwroot)) continue;
      try {
        const ctx = await probe(tab.id);
        if (ctx && ctx.wwwroot === wwwroot && ctx.signedIn) {
          await applyDue(tab.id, ctx, now);
          done = true;
          break;
        }
      } catch {
        // tab mid-navigation or signed out; try the next one
      }
    }
    if (!done) stranded = true;
  }
  await chrome.action.setBadgeBackgroundColor({ color: '#E5534B' });
  await chrome.action.setBadgeText({ text: stranded ? '!' : '' });
  // a stranded revert is already past due, so scheduling by deadline would fire every second
  if (stranded) chrome.alarms.create('moonitaur-revert', { delayInMinutes: RETRY_MINUTES });
  else await schedule(await allReverts());
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'moonitaur-revert') runDueReverts();
});

chrome.runtime.onInstalled.addListener(runDueReverts);
chrome.runtime.onStartup.addListener(runDueReverts);
