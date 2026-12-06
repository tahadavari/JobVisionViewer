(() => {
  const pageOrigin = 'https://jobvision.ir';
  const endpoint = 'https://candidateapi.jobvision.ir/api/v1/Application/GetListOfApplications';
  const channel = 'karnama:applications';
  if (!new URL(location.href).searchParams.has('jv-dashboard-sync')) return;

  const xhrPrototype = XMLHttpRequest.prototype;
  const nativeOpen = xhrPrototype.open;
  const nativeSetHeader = xhrPrototype.setRequestHeader;
  const nativeSend = xhrPrototype.send;
  const applicationRequests = new WeakMap();
  let session;

  function restore() {
    if (xhrPrototype.open === open) xhrPrototype.open = nativeOpen;
    if (xhrPrototype.setRequestHeader === setHeader) xhrPrototype.setRequestHeader = nativeSetHeader;
    if (xhrPrototype.send === send) xhrPrototype.send = nativeSend;
  }

  function open(method, url, ...args) {
    const result = nativeOpen.call(this, method, url, ...args);
    try {
      if (String(method).toUpperCase() === 'POST' && new URL(url, location.href).href === endpoint) {
        applicationRequests.set(this, {});
      }
    } catch {
      return result;
    }
    return result;
  }

  function setHeader(name, value) {
    const result = nativeSetHeader.call(this, name, value);
    const request = applicationRequests.get(this);
    if (request && String(name).toLowerCase() === 'authorization') {
      request.authorization = String(value);
    }
    return result;
  }

  function send(body) {
    const result = nativeSend.call(this, body);
    const request = applicationRequests.get(this);
    if (request?.authorization && !session) {
      // The site's authorization stays in the source tab's page context.
      session = { authorization: request.authorization, credentials: this.withCredentials };
      restore();
    }
    return result;
  }

  xhrPrototype.open = open;
  xhrPrototype.setRequestHeader = setHeader;
  xhrPrototype.send = send;
  setTimeout(restore, 30_000);

  function pick(record) {
    const status = record?.applicationStatus;
    const job = record?.jobPost;
    const company = job?.company;
    return {
      applicationId: record?.applicationId,
      stageTitle: status?.titleFa || status?.title || status?.titleEn,
      applicationTime: record?.applicationTime,
      firstSeenTimeByEmployer: record?.firstSeenTimeByEmployer,
      lastJobPostCheckTime: record?.lastJobPostCheckTime,
      employerFeedback: typeof record?.employerFeedback === 'string' ? record.employerFeedback : null,
      matchScore: record?.matchScore,
      isFeatured: record?.isFeatured === true,
      job: {
        id: job?.id,
        title: job?.title,
        isExpired: job?.expireTime?.isExpired,
        company: company?.nameFa || company?.name || company?.nameEn
      }
    };
  }

  function fetchPage(scope, page, size) {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      nativeOpen.call(xhr, 'POST', endpoint, true);
      xhr.timeout = 20_000;
      xhr.withCredentials = session.credentials;
      nativeSetHeader.call(xhr, 'Accept', 'application/json, text/plain, */*');
      nativeSetHeader.call(xhr, 'Content-Type', 'application/json');
      nativeSetHeader.call(xhr, 'Authorization', session.authorization);
      xhr.onload = () => {
        if (xhr.status === 401 || xhr.status === 403) return resolve({ error: 'auth' });
        if (xhr.status === 429) return resolve({ error: 'limited' });
        if (xhr.status >= 500) return resolve({ error: 'network' });
        if (xhr.status !== 200) return resolve({ error: 'api', httpStatus: xhr.status });
        try {
          const response = JSON.parse(xhr.responseText);
          if (!response.isSuccess || !Array.isArray(response.data?.result)) {
            return resolve({ error: 'api' });
          }
          const { result, totalCount, currentPage, pageSize } = response.data;
          resolve({ records: result.map(pick), totalCount, currentPage, pageSize });
        } catch {
          resolve({ error: 'api' });
        }
      };
      xhr.onerror = xhr.ontimeout = xhr.onabort = () => resolve({ error: 'network' });
      nativeSend.call(xhr, JSON.stringify({
        applicationStatus: scope, pageSize: size, pageNumber: page, jobFairId: null,
        // Canceled and closed views do not expose the status-date sort.
        sortType: scope === 0 ? 2 : 1
      }));
    });
  }

  window.addEventListener('message', async (event) => {
    const message = event.data;
    if (event.source !== window || event.origin !== pageOrigin || message?.channel !== channel ||
      message.direction !== 'request' || typeof message.id !== 'string') return;

    let result;
    if (message.operation === 'ready') {
      result = { ready: Boolean(session) };
    } else if (message.operation === 'list' && [0, 5, 6].includes(message.scope) &&
      Number.isInteger(message.page) && message.page > 0 && [10, 50].includes(message.size)) {
      try {
        result = session ? await fetchPage(message.scope, message.page, message.size) : { error: 'auth' };
      } catch {
        result = { error: 'network' };
      }
    } else {
      return;
    }
    window.postMessage({ channel, direction: 'response', id: message.id, result }, pageOrigin);
  });
})();
