// reads two attributes on <body> so the worker can colour the icon
(() => {
  const body = document.body;
  const moodle = Boolean(body && body.id.startsWith('page-') && /(^|\s)pagelayout-/.test(body.className));
  chrome.runtime.sendMessage({ moonitaurDetect: moodle }).catch(() => {});
})();
