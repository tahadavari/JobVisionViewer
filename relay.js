(() => {
  const pageOrigin = 'https://jobvision.ir';
  const channel = 'karnama:applications';
  if (!new URL(location.href).searchParams.has('jv-dashboard-sync')) return;

  const pending = new Map();

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (event.source !== window || event.origin !== pageOrigin || message?.channel !== channel ||
      message.direction !== 'response') return;
    const call = pending.get(message.id);
    if (!call) return;
    clearTimeout(call.timer);
    pending.delete(message.id);
    call.answer(message.result);
  });

  chrome.runtime.onMessage.addListener((message, sender, answer) => {
    if (sender.id !== chrome.runtime.id || message?.channel !== channel) return false;

    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pending.delete(id);
      answer({ error: 'network' });
    }, message.operation === 'ready' ? 800 : 22_000);

    pending.set(id, { answer, timer });
    window.postMessage({
      channel, direction: 'request', id,
      operation: message.operation, scope: message.scope, page: message.page, size: message.size
    }, pageOrigin);
    return true;
  });
})();
