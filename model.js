export const STORAGE_KEY = 'karnama.snapshot.v1';

export const STAGES = {
  pending: { label: 'در انتظار بررسی', tone: 'amber', icon: 'clock' },
  screening: { label: 'ارزیابی اولیه', tone: 'blue', icon: 'layers' },
  final: { label: 'ارزیابی نهایی', tone: 'green', icon: 'check' },
  rejected: { label: 'رد شده', tone: 'red', icon: 'x' },
  withdrawn: { label: 'انصراف داده‌شده', tone: 'slate', icon: 'minus' },
  unknown: { label: 'مرحله نامشخص', tone: 'slate', icon: 'help' }
};

const formatter = new Intl.NumberFormat('fa-IR');
const iranCalendar = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  dateStyle: 'medium', timeZone: 'Asia/Tehran'
});
const gregorianParts = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'Asia/Tehran'
});
const persianParts = new Intl.DateTimeFormat('en-u-ca-persian', {
  year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC'
});
const DAY = 86_400_000;
const MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
];
const AMOUNTS = { یک: 1, دو: 2, سه: 3, چهار: 4, پنج: 5, شش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10 };

export const number = (value) => formatter.format(value);

export function cleanText(value) {
  return typeof value === 'string' ? value.trim().slice(0, 500) : '';
}

export function searchText(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[\u200C\u200D]/g, ' ')
    .replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/\s+/g, ' ').trim().toLowerCase();
}

function dateParts(formatter, timestamp) {
  const values = formatter.formatToParts(timestamp);
  return Object.fromEntries(values.filter((part) => part.type !== 'literal')
    .map(({ type, value }) => [type, Number(value)]));
}

function tehranDay(timestamp) {
  const { year, month, day } = dateParts(gregorianParts, timestamp);
  return Date.UTC(year, month - 1, day, 12);
}

function jalaliDay(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let low = Math.floor(Date.UTC(year + 621, 2, 18) / DAY);
  let high = low + 373;
  const target = year * 10_000 + month * 100 + day;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const date = dateParts(persianParts, mid * DAY);
    const value = date.year * 10_000 + date.month * 100 + date.day;
    if (value === target) return mid * DAY + DAY / 2;
    if (value < target) low = mid + 1;
    else high = mid - 1;
  }
  return null;
}

export function dateOf(label, since) {
  const raw = searchText(label);
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}t/i.test(raw)) {
    const timestamp = Date.parse(raw);
    return Number.isFinite(timestamp) ? timestamp : null;
  }
  const exact = raw.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (exact) {
    const [, year, month, day] = exact.map(Number);
    return year < 1600 ? jalaliDay(year, month, day) : Date.UTC(year, month - 1, day, 12);
  }
  const named = raw.match(/^(\d{1,2})\s+(\S+)(?:\s+(\d{2,4}))?$/);
  if (named && MONTHS.includes(named[2])) {
    const currentYear = dateParts(persianParts, tehranDay(since)).year;
    const month = MONTHS.indexOf(named[2]) + 1;
    let year = named[3] ? Number(named[3]) : currentYear;
    if (year < 100) year += Math.floor(currentYear / 100) * 100;
    const candidate = jalaliDay(year, month, Number(named[1]));
    if (!named[3] && candidate > tehranDay(since)) return jalaliDay(year - 1, month, Number(named[1]));
    return candidate;
  }
  if (/^(امروز|دیروز|پریروز)/.test(raw)) {
    const offset = raw.startsWith('پریروز') ? 2 : raw.startsWith('دیروز') ? 1 : 0;
    return tehranDay(since) - offset * DAY;
  }
  if (/(لحظاتی|همین حالا|چند ثانیه)/.test(raw)) return since;
  const relative = raw.match(/(\d+|یک|دو|سه|چهار|پنج|شش|هفت|هشت|نه|ده)\s*(ثانیه|دقیقه|ساعت|روز|هفته|ماه|سال)/);
  if (!relative) return null;
  const count = AMOUNTS[relative[1]] ?? Number(relative[1]);
  const unit = { ثانیه: 1000, دقیقه: 60_000, ساعت: 3_600_000, روز: DAY, هفته: 7 * DAY, ماه: 30 * DAY, سال: 365 * DAY }[relative[2]];
  return unit >= DAY ? tehranDay(since) - count * unit : since - count * unit;
}

export const formatDate = (time) => Number.isFinite(time) ? iranCalendar.format(time) : '—';

export function dateLabel(label, parsed, syncedAt, now = Date.now()) {
  if (!label) return '—';
  if (/^\d{4}-\d{2}-\d{2}T/i.test(label)) return formatDate(parsed);
  return tehranDay(syncedAt) !== tehranDay(now) && Number.isFinite(parsed) ? formatDate(parsed) : label;
}

function stageFrom(title, scope) {
  const label = searchText(title);
  if (/انصراف|cancel|withdraw/.test(label) || scope === 5) return 'withdrawn';
  if (/رد شده|ردشده|rejected/.test(label)) return 'rejected';
  if (/نهایی|تایید|تأیید|accept|final/.test(label)) return 'final';
  if (/اولیه|در حال بررسی|در اولویت بررسی|screening|shortlist/.test(label)) return 'screening';
  if (/انتظار|دریافت|pending|received/.test(label)) return 'pending';
  return 'unknown';
}

export function normalizeApplication(record, scope, syncedAt) {
  const id = Number(record?.applicationId);
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const stageTitle = cleanText(record.stageTitle);
  const title = cleanText(record.job?.title) || 'موقعیت شغلی';
  const employerSeen = cleanText(record.firstSeenTimeByEmployer);
  const submitted = cleanText(record.applicationTime);
  const panelCheck = cleanText(record.lastJobPostCheckTime);
  const jobId = Number(record.job?.id);
  const score = typeof record.matchScore === 'number' && record.matchScore >= 0 && record.matchScore <= 100
    ? record.matchScore : null;

  return {
    id,
    jobId: Number.isSafeInteger(jobId) && jobId > 0 ? jobId : null,
    title,
    company: cleanText(record.job?.company) || 'شرکت ثبت نشده',
    stage: stageFrom(stageTitle, scope),
    stageTitle,
    closed: scope === 6 || record.job?.isExpired === true,
    submitted,
    submittedAt: dateOf(submitted, syncedAt),
    employerSeen,
    employerSeenAt: dateOf(employerSeen, syncedAt),
    panelCheck,
    panelCheckAt: dateOf(panelCheck, syncedAt),
    employerFeedback: cleanText(record.employerFeedback),
    starred: record.isFeatured === true,
    score
  };
}

export function mergeRows(rows, previous, syncedAt) {
  const byId = new Map();
  for (const row of rows) {
    if (!row) continue;
    const known = byId.get(row.id);
    if (!known) {
      byId.set(row.id, row);
      continue;
    }
    const preferred = row.stage !== 'unknown' && known.stage === 'unknown' ? row : known;
    const other = preferred === row ? known : row;
    byId.set(row.id, {
      ...preferred,
      closed: known.closed || row.closed,
      employerSeen: preferred.employerSeen || other.employerSeen,
      employerSeenAt: preferred.employerSeenAt ?? other.employerSeenAt,
      panelCheck: preferred.panelCheck || other.panelCheck,
      panelCheckAt: preferred.panelCheckAt ?? other.panelCheckAt
    });
  }

  const prior = new Map((previous?.records || []).map((row) => [row.id, row]));
  return [...byId.values()].map((row) => {
    const old = prior.get(row.id);
    if (!old) return { ...row, history: [] };
    const changes = [];
    if (old.stage !== row.stage) {
      changes.push({ at: syncedAt, type: 'stage', from: old.stage, to: row.stage });
    }
    if (old.closed !== row.closed) {
      changes.push({ at: syncedAt, type: 'listing', closed: row.closed });
    }
    // A translated or relative timestamp may change each day without another view.
    if (!old.employerSeen && row.employerSeen) {
      changes.push({ at: syncedAt, type: 'view' });
    }
    return { ...row, history: [...changes, ...(old.history || [])].slice(0, 16) };
  });
}

export function activityAt(row) {
  return Math.max(row.history?.[0]?.at || 0, row.employerSeenAt || 0, row.submittedAt || 0);
}

export function filterRows(records, { view, query, stage, listing, sort }) {
  const words = searchText(query).split(' ').filter(Boolean);
  return records.filter((row) => {
    if (view === 'seen' && !row.employerSeen) return false;
    if (view === 'active' && (row.closed || ['withdrawn', 'rejected'].includes(row.stage))) return false;
    if (view === 'closed' && !row.closed) return false;
    if (view === 'history' && !row.history?.length) return false;
    if (stage !== 'any' && row.stage !== stage) return false;
    if (listing !== 'any' && row.closed !== (listing === 'closed')) return false;
    const haystack = searchText([row.title, row.company, row.stageTitle].join(' '));
    return words.every((word) => haystack.includes(word));
  }).sort((a, b) => {
    if (sort === 'submission') return (b.submittedAt || 0) - (a.submittedAt || 0) || b.id - a.id;
    if (sort === 'view') return Number(Boolean(b.employerSeen)) - Number(Boolean(a.employerSeen)) ||
      (b.employerSeenAt || 0) - (a.employerSeenAt || 0) || b.id - a.id;
    return activityAt(b) - activityAt(a) || b.id - a.id;
  });
}
