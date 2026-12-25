'use strict';

// Reuse our own recorder. No access to page URLs, history or other tabs' content is requested.
const recorderURL = chrome.runtime.getURL('recorder.html');
let opening;

async function showRecorder() {
  const pages = await chrome.runtime.getContexts({
    contextTypes: ['TAB'],
    documentUrls: [recorderURL]
  });
  for (const page of pages) {
    if (page.tabId < 0) continue;
    try {
      await chrome.tabs.update(page.tabId, {active: true});
      await chrome.windows.update(page.windowId, {focused: true});
      return;
    } catch {
      // A tab may have closed between the lookup and activation.
    }
  }
  await chrome.tabs.create({url: recorderURL});
}

chrome.action.onClicked.addListener(() => {
  if (!opening) {
    opening = showRecorder()
      .catch(error => console.error('无法打开录制台', error))
      .finally(() => { opening = undefined; });
  }
});
