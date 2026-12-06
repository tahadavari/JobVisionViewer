import { dateLabel, filterRows, formatDate, number, STAGES, STORAGE_KEY } from './model.js';
import { demoSnapshot } from './demo.js';

const paths = {
  briefcase: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13a24 24 0 0 0 18 0m-9 0v3"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 8a7 7 0 0 1 11-2l3 6M4 12l3 6a7 7 0 0 0 11-2"/>',
  eye: '<path d="M2 12s3.7-6 10-6 10 6 10 6-3.7 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
  external: '<path d="M14 4h6v6m0-6-9 9m7 0v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  shield: '<path d="M12 3 5 6v5c0 4 2.4 7 7 10 4.6-3 7-6 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  inbox: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 13h5l1 2h4l1-2h5"/>',
  archive: '<path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M4 4h16v4H4zM10 12h4"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  minus: '<path d="M6 12h12"/>',
  help: '<circle cx="12" cy="12" r="8"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7m0 3h.01"/>',
  history: '<path d="M3 11a9 9 0 1 1 2.6 7M3 5v6h6m3-4v5l3 2"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  sort: '<path d="M8 5v14m-3-3 3 3 3-3m5 3V5m-3 3 3-3 3 3"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>'
};

const views = [
  { key: 'all', name: 'همه', icon: 'inbox' },
  { key: 'active', name: 'در جریان', icon: 'layers' },
  { key: 'seen', name: 'مشاهده‌شده', icon: 'eye' },
  { key: 'closed', name: 'آگهی بسته', icon: 'archive' },
  { key: 'history', name: 'تغییرات', icon: 'history' }
];
const metricDefinitions = [
  { key: 'all', label: 'کل درخواست‌ها', icon: 'inbox', tone: 'blue' },
  { key: 'active', label: 'در جریان', icon: 'layers', tone: 'amber' },
  { key: 'seen', label: 'مشاهده‌شده', icon: 'eye', tone: 'green' },
  { key: 'closed', label: 'آگهی بسته', icon: 'archive', tone: 'slate' }
];
const errorMessages = {
  auth: 'اتصال به حساب برقرار نشد. در همین پروفایل کروم وارد جاب‌ویژن شوید و دوباره همگام کنید.',
  api: 'جاب‌ویژن پاسخ قابل‌خواندن نداد. داده‌های فعلی در داشبورد محفوظ‌اند.',
  changed: 'فهرست حین دریافت تغییر کرد. دوباره همگام کنید تا همهٔ صفحه‌ها کامل دریافت شوند.',
  limited: 'جاب‌ویژن موقتاً تعداد درخواست‌ها را محدود کرده. چند دقیقهٔ دیگر دوباره همگام کنید.',
  busy: 'همگام‌سازی در تب دیگری در جریان است.',
  network: 'دریافت اطلاعات کامل نشد. اتصال را بررسی کنید و دوباره همگام کنید.',
  preview: 'این پیش‌نمایش با داده‌های نمونه است. همگام‌سازی از نسخهٔ اکستنشن کروم در دسترس است.'
};
const extension = globalThis.chrome?.runtime?.id ? globalThis.chrome : null;
const pageSize = 12;
const state = {
  snapshot: demoSnapshot(), view: 'all', query: '', stage: 'any', listing: 'any',
  sort: 'activity', page: 1, syncPort: null, pingTimer: null
};

const $ = (id) => document.getElementById(id);
const fields = {
  search: $('search'), stage: $('stage-filter'), listing: $('listing-filter'), sort: $('sort')
};

function element(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function icon(name, target = element('i')) {
  target.dataset.icon = name;
  target.setAttribute('aria-hidden', 'true');
  target.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    paths[name] + '</svg>';
  return target;
}

function linkToJob(row) {
  if (!row.jobId) return '';
  const slug = row.title.trim().replace(/\s+/g, '-').replace(/[\/#?]/g, '-');
  return 'https://jobvision.ir/jobs/' + row.jobId + '/' + encodeURIComponent(slug);
}

function companyMark(row, target = element('span', 'company-mark')) {
  const palette = ['blue', 'green', 'amber', 'slate', 'red'];
  const index = [...row.company].reduce((sum, char) => sum + char.codePointAt(0), 0);
  target.dataset.tone = palette[index % palette.length];
  target.textContent = [...row.company.trim()][0]?.toLocaleUpperCase() || '•';
  target.setAttribute('aria-hidden', 'true');
  return target;
}

function badges(row) {
  const nodes = [];
  const stage = STAGES[row.stage] || STAGES.unknown;
  const badge = element('span', 'badge');
  badge.dataset.tone = stage.tone;
  const label = row.stage === 'unknown' && row.stageTitle && !row.closed ? row.stageTitle : stage.label;
  badge.append(icon(stage.icon), element('span', '', label));
  nodes.push(badge);
  if (row.closed) {
    const closed = element('span', 'badge closed');
    closed.append(icon('archive'), element('span', '', 'آگهی بسته'));
    nodes.push(closed);
  }
  return nodes;
}

function viewButton(definition, count) {
  const button = element('button', count === undefined ? 'view' : 'metric');
  button.type = 'button';
  button.dataset.view = definition.key;
  button.setAttribute('aria-pressed', String(state.view === definition.key));
  if (count === undefined) {
    button.append(icon(definition.icon), element('span', '', definition.name));
    return button;
  }
  const glyph = element('span', 'metric-icon');
  glyph.dataset.tone = definition.tone;
  glyph.append(icon(definition.icon));
  const copy = element('span', 'metric-copy');
  copy.append(element('strong', '', number(count)), element('small', '', definition.label));
  button.append(glyph, copy);
  return button;
}

function entryDate(label, parsed) {
  return dateLabel(label, parsed, state.snapshot.syncedAt);
}

function resultRow(row) {
  const li = element('li');
  const button = element('button', 'row-layout application-row');
  button.type = 'button';
  button.dataset.id = row.id;
  const stage = element('span', 'badges');
  stage.append(...badges(row));

  const job = element('span', 'job');
  const jobText = element('span', 'job-text');
  const title = element('strong', '', row.title);
  title.dir = 'auto';
  const submitted = row.submitted ? ' · ارسال ' + entryDate(row.submitted, row.submittedAt) : '';
  jobText.append(title, element('small', '', row.company + submitted));
  job.append(companyMark(row), jobText);

  const seen = element('span', 'seen-cell');
  seen.append(element('span', 'mobile-seen-label', 'اولین مشاهده'));
  if (row.employerSeen) {
    seen.append(element('span', '', entryDate(row.employerSeen, row.employerSeenAt)));
  } else {
    seen.append(element('span', 'unseen', 'ثبت نشده'));
  }
  const arrow = element('span', 'row-arrow');
  arrow.append(icon('left'));
  button.append(job, stage, seen, arrow);
  li.append(button);
  return li;
}

function viewCount(view) {
  return filterRows(state.snapshot.records, { view, query: '', stage: 'any', listing: 'any', sort: 'activity' }).length;
}

function renderMetrics() {
  const count = state.snapshot.records.length;
  const seen = viewCount('seen');
  const ratio = count ? Math.round(seen / count * 100) : 0;
  $('rate-value').textContent = count ? new Intl.NumberFormat('fa-IR', { style: 'percent' }).format(seen / count) : '—';
  $('rate-progress').value = ratio;
  $('rate-caption').textContent = number(seen) + ' از ' + number(count) + ' درخواست';
  $('metrics').replaceChildren(...metricDefinitions.map((definition) => viewButton(definition, viewCount(definition.key))));
  const label = $('source-label');
  label.lastChild.textContent = state.snapshot.demo ? 'نمایش داده‌های نمونه' : 'آخرین همگام‌سازی ' +
    new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(state.snapshot.syncedAt);
}

function updateNavigation() {
  for (const button of document.querySelectorAll('button[data-view]')) {
    button.setAttribute('aria-pressed', String(state.view === button.dataset.view));
  }
}

function renderRecent() {
  const rows = filterRows(state.snapshot.records, {
    view: 'seen', query: '', stage: 'any', listing: 'any', sort: 'view'
  }).slice(0, 5);
  $('recent-views').replaceChildren(...rows.map((row) => {
    const li = element('li');
    const button = element('button', 'recent-row');
    button.type = 'button';
    button.dataset.id = row.id;
    const label = element('span');
    const title = element('strong', '', row.title);
    title.dir = 'auto';
    label.append(title, element('small', '', row.company));
    button.append(label, element('time', 'recent-date', entryDate(row.employerSeen, row.employerSeenAt)));
    li.append(button);
    return li;
  }));
  $('recent-empty').hidden = rows.length > 0;
  $('all-seen').hidden = rows.length === 0;
}

function renderList() {
  const rows = filterRows(state.snapshot.records, state);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  state.page = Math.min(state.page, pages);
  const first = (state.page - 1) * pageSize;
  $('results-summary').textContent = number(rows.length) + ' درخواست';
  $('applications').replaceChildren(...rows.slice(first, first + pageSize).map(resultRow));
  $('pagination').hidden = pages <= 1;
  $('page-label').textContent = 'صفحهٔ ' + number(state.page) + ' از ' + number(pages);
  $('prev-page').disabled = state.page === 1;
  $('next-page').disabled = state.page === pages;
  $('empty').hidden = rows.length !== 0;
  document.querySelector('.table-head').hidden = rows.length === 0;
  const filtered = Boolean(state.query || state.stage !== 'any' || state.listing !== 'any');
  $('reset-filters').hidden = !filtered;
  $('empty-title').textContent = filtered ? 'درخواستی پیدا نشد' : 'این نما هنوز خالی است';
  $('empty-text').textContent = filtered ? 'عبارت جست‌وجو یا فیلترها را تغییر دهید.' :
    state.view === 'history' ? 'با همگام‌سازی دوباره، تغییرات تازهٔ درخواست‌ها اینجا ثبت می‌شوند.' :
      'در داده‌های فعلی درخواستی برای نمایش وجود ندارد.';
}

function setView(view) {
  state.view = view;
  state.page = 1;
  if (view === 'seen') state.sort = fields.sort.value = 'view';
  else if (state.sort === 'view') state.sort = fields.sort.value = 'activity';
  updateNavigation();
  renderList();
}

function clearFilters() {
  state.query = fields.search.value = '';
  state.stage = fields.stage.value = 'any';
  state.listing = fields.listing.value = 'any';
  state.page = 1;
  renderList();
}

function changePage(delta) {
  state.page += delta;
  renderList();
  function needsScroll() { return $('inbox-title').getBoundingClientRect().top < 0; }
  if (needsScroll()) $('inbox-title').scrollIntoView({ block: 'start' });
  if ($('prev-page').disabled) $('next-page').focus({ preventScroll: true });
  else if ($('next-page').disabled) $('prev-page').focus({ preventScroll: true });
}

function fact(label, value) {
  const block = element('div');
  block.append(element('dt', '', label), element('dd', '', value));
  return block;
}

function historyEvent(event) {
  if (event.type === 'view') return 'زمان اولین مشاهده برای این درخواست ثبت شد.';
  if (event.type === 'listing') return event.closed ? 'آگهی بسته شد.' : 'آگهی دوباره باز شد.';
  return (STAGES[event.from]?.label || 'مرحله نامشخص') + ' ← ' + (STAGES[event.to]?.label || 'مرحله نامشخص');
}

function showDetails(id) {
  const row = state.snapshot.records.find((item) => item.id === Number(id));
  if (!row) return;
  companyMark(row, $('detail-mark'));
  $('details-title').textContent = row.title;
  $('detail-company').textContent = row.company;
  $('detail-badges').replaceChildren(...badges(row));
  $('detail-facts').replaceChildren(
    fact('ارسال رزومه', entryDate(row.submitted, row.submittedAt)),
    fact('اولین مشاهدهٔ رزومه', row.employerSeen ? entryDate(row.employerSeen, row.employerSeenAt) : 'زمانی ثبت نشده'),
    fact('آخرین مراجعه به پنل آگهی', entryDate(row.panelCheck, row.panelCheckAt)),
    fact('وضعیت آگهی', row.closed ? 'بسته' : 'باز')
  );
  if (row.starred) $('detail-facts').append(fact('اولویت من', 'درخواست اولویت‌دار'));
  $('feedback-section').hidden = !row.employerFeedback;
  $('detail-feedback').textContent = row.employerFeedback;
  const history = row.history?.length ? row.history.map((event) => {
    const li = element('li', '', historyEvent(event));
    li.append(element('span', '', 'ثبت در ' + formatDate(event.at)));
    return li;
  }) : [element('li', 'subtle', 'هنوز تغییری بین همگام‌سازی‌ها ثبت نشده.')];
  $('detail-history').replaceChildren(...history);
  const href = linkToJob(row);
  $('detail-link').hidden = !href;
  if (href) $('detail-link').href = href;
  else $('detail-link').removeAttribute('href');
  $('details').showModal();
}

function report(text, tone = 'info', { login = false, cancel = false } = {}) {
  $('sync-status').hidden = false;
  $('sync-status').dataset.tone = tone;
  $('sync-message').textContent = text;
  $('login-link').hidden = !login;
  $('cancel-sync').hidden = !cancel;
}

function finishSync() {
  clearInterval(state.pingTimer);
  state.pingTimer = null;
  const port = state.syncPort;
  state.syncPort = null;
  port?.disconnect();
  $('sync-button').disabled = false;
  $('sync-button').removeAttribute('aria-busy');
  $('cancel-sync').hidden = true;
}

function showSnapshot(snapshot) {
  state.snapshot = snapshot;
  state.page = 1;
  if ($('details').open) $('details').close();
  renderMetrics();
  renderRecent();
  renderList();
}

function startSync() {
  if (!extension) {
    report(errorMessages.preview, 'info');
    return;
  }
  if (state.syncPort) return;
  const port = extension.runtime.connect({ name: 'karnama:sync' });
  state.syncPort = port;
  $('sync-button').disabled = true;
  $('sync-button').setAttribute('aria-busy', 'true');
  report('در حال اتصال به حساب جاب‌ویژن…', 'info', { cancel: true });
  port.onMessage.addListener((message) => {
    if (message.type === 'progress' && message.phase === 'loading') {
      report('در حال دریافت ' + message.label + ' · ' + number(message.done) + ' از ' + number(message.total), 'info', { cancel: true });
    } else if (message.type === 'complete') {
      finishSync();
      showSnapshot(message.snapshot);
      report(number(message.snapshot.records.length) + ' درخواست همگام شد.', 'success');
    } else if (message.type === 'cancelled') {
      finishSync();
      report('همگام‌سازی لغو شد.');
    } else if (message.type === 'error') {
      finishSync();
      report(errorMessages[message.code] || errorMessages.network, 'error', { login: message.code === 'auth' });
    }
  });
  port.onDisconnect.addListener(() => {
    if (state.syncPort !== port) return;
    state.syncPort = null;
    finishSync();
    report(errorMessages.network, 'error');
  });
  state.pingTimer = setInterval(() => state.syncPort?.postMessage({ type: 'ping' }), 15_000);
  port.postMessage({ type: 'start' });
}

for (const node of document.querySelectorAll('[data-icon]')) icon(node.dataset.icon, node);
$('views').replaceChildren(...views.map((view) => viewButton(view)));
fields.stage.add(new Option('همه مراحل', 'any'));
for (const [key, stage] of Object.entries(STAGES)) fields.stage.add(new Option(stage.label, key));

for (const [key, control] of Object.entries(fields)) {
  control.addEventListener(key === 'search' ? 'input' : 'change', () => {
    state[key === 'search' ? 'query' : key] = control.value;
    state.page = 1;
    renderList();
  });
}

for (const list of [$('views'), $('metrics')]) list.addEventListener('click', (event) => {
  const control = event.target.closest('button[data-view]');
  if (control) setView(control.dataset.view);
});
for (const list of [$('applications'), $('recent-views')]) list.addEventListener('click', (event) => {
  const row = event.target.closest('button[data-id]');
  if (row) showDetails(row.dataset.id);
});

$('prev-page').addEventListener('click', () => changePage(-1));
$('next-page').addEventListener('click', () => changePage(1));
$('reset-filters').addEventListener('click', clearFilters);
$('all-seen').addEventListener('click', () => {
  clearFilters();
  setView('seen');
  $('views').querySelector('[data-view="seen"]').focus();
});
$('sync-button').addEventListener('click', startSync);
$('cancel-sync').addEventListener('click', () => {
  state.syncPort?.postMessage({ type: 'cancel' });
  $('cancel-sync').hidden = true;
});

showSnapshot(state.snapshot);
if (extension) {
  extension.storage.local.get(STORAGE_KEY).then((values) => {
    const snapshot = values[STORAGE_KEY];
    if (Array.isArray(snapshot?.records) && Number.isFinite(snapshot.syncedAt)) showSnapshot(snapshot);
  }).catch(() => report('داده‌های ذخیره‌شده خوانده نشدند. می‌توانید دوباره همگام کنید.', 'error'));
}
