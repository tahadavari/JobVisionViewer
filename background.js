import { mergeRows, normalizeApplication, STORAGE_KEY } from './model.js';

const channel = 'karnama:applications';
const dashboardUrl = chrome.runtime.getURL('dashboard.html');
const sourceUrl = 'https://jobvision.ir/my-applications?page=1&status=0&sortType=2&jv-dashboard-sync=1';
const scopes = [
  { id: 0, label: 'درخواست‌های فعال و ردشده' },
  { id: 5, label: 'انصراف‌ها' },
  { id: 6, label: 'آگهی‌های بسته‌شده' }
];
let activeSync;

void chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

chrome.action.onClicked.addListener(async () => {
  const [context] = await chrome.runtime.getContexts({
    contextTypes: ['TAB'], documentUrls: [dashboardUrl]
  });
  if (context?.tabId >= 0) {
    await chrome.tabs.update(context.tabId, { active: true });
    if (context.windowId >= 0) await chrome.windows.update(context.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url: dashboardUrl });
  }
});

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'karnama:sync' || port.sender?.url !== dashboardUrl) return;

  let connected = true;
  const post = (message) => {
    if (connected) port.postMessage(message);
  };

  port.onDisconnect.addListener(() => {
    connected = false;
    if (activeSync?.port === port) activeSync.controller.abort();
  });

  port.onMessage.addListener((message) => {
    if (message?.type === 'cancel' && activeSync?.port === port) activeSync.controller.abort();
    if (message?.type === 'ping' && activeSync?.port === port) post({ type: 'pong' });
    if (message?.type !== 'start') return;
    if (activeSync) {
      post({ type: 'error', code: 'busy' });
      return;
    }
    const controller = new AbortController();
    activeSync = { port, controller };
    void sync(post, controller.signal).finally(() => { activeSync = null; });
  });
});

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fault = (code) => Object.assign(new Error(code), { code });

async function ask(tabId, operation, parameters = {}) {
  return chrome.tabs.sendMessage(tabId, { channel, operation, ...parameters });
}

async function waitForSession(tabId, signal) {
  const deadline = Date.now() + 26_000;
  do {
    signal.throwIfAborted();
    try {
      if ((await ask(tabId, 'ready'))?.ready) return;
    } catch {
      // The first page may still be loading.
    }
    await pause(450);
  } while (Date.now() < deadline);

  throw fault('auth');
}

async function fetchPage(tabId, scope, page, size, signal) {
  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    let result;
    try {
      result = await ask(tabId, 'list', { scope, page, size });
    } catch {
      result = { error: 'network' };
    }
    if (result?.error !== 'network' || attempt === 1) return result;
    await pause(700);
  }
}

async function collectScope(tabId, scope, syncedAt, onPage, signal) {
  const seen = new Map();
  let total = 0;
  let received = 0;
  let size = 50;
  let page = 1;

  do {
    let result = await fetchPage(tabId, scope.id, page, size, signal);
    if (page === 1 && result?.error === 'api' && size === 50) {
      size = 10;
      result = await fetchPage(tabId, scope.id, page, size, signal);
    }
    signal.throwIfAborted();
    if (result?.error) throw fault(result.error);
    if (!Array.isArray(result?.records) || !Number.isSafeInteger(result.totalCount) ||
      result.totalCount < 0 || result.currentPage !== page) throw fault('api');

    if (page === 1) {
      total = result.totalCount;
      if (result.pageSize === 10) size = 10;
    }
    if (page > 1 && result.records.length === 0 && received < total) throw fault('changed');

    received += result.records.length;
    for (const raw of result.records) {
      const row = normalizeApplication(raw, scope.id, syncedAt);
      if (!row) throw fault('api');
      seen.set(row.id, row);
    }
    onPage(seen.size, total);
    if (seen.size >= total) break;
    if (result.records.length === 0 || received >= total) throw fault('changed');

    page++;
    await pause(140);
  } while (true);

  return [...seen.values()];
}

async function sync(post, signal) {
  let tab;
  const closeSource = () => {
    if (tab?.id != null) void chrome.tabs.remove(tab.id).catch(() => {});
  };
  signal.addEventListener('abort', closeSource, { once: true });

  try {
    post({ type: 'progress', phase: 'connecting', done: 0 });
    tab = await chrome.tabs.create({ url: sourceUrl, active: false });
    await waitForSession(tab.id, signal);

    const previous = (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY];
    const records = [];
    const readAt = Date.now();
    for (const scope of scopes) {
      const partial = await collectScope(tab.id, scope, readAt, (done, total) => {
        post({ type: 'progress', phase: 'loading', label: scope.label, done, total });
      }, signal);
      records.push(...partial);
    }

    signal.throwIfAborted();
    const syncedAt = Date.now();
    const snapshot = { syncedAt, records: mergeRows(records, previous, syncedAt) };
    await chrome.storage.local.set({ [STORAGE_KEY]: snapshot });
    post({ type: 'complete', snapshot });
  } catch (error) {
    post(signal.aborted ? { type: 'cancelled' } : { type: 'error', code: error.code || 'network' });
  } finally {
    signal.removeEventListener('abort', closeSource);
    closeSource();
  }
}
