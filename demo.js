import { mergeRows, normalizeApplication } from './model.js';

const sample = [
  ['مهندس ارشد بک‌اند', 'راهکارهای ابری مدار', 'ارزیابی اولیه', false, '۲ روز پیش', 'امروز'],
  ['Tech Lead', 'داده‌پردازان سپید', 'در انتظار بررسی', false, 'دیروز', ''],
  ['مهندس نرم‌افزار', 'شبکه هوشمند پارس', 'ارزیابی اولیه', true, '۵ روز پیش', 'دیروز'],
  ['Platform Engineer', 'زیرساخت آوند', 'ارزیابی نهایی', false, '۸ روز پیش', '۳ روز پیش'],
  ['توسعه‌دهنده بک‌اند', 'ابرهای آبی', 'در انتظار بررسی', false, '۳ روز پیش', ''],
  ['Senior Software Engineer', 'پلتفرم کاوش', 'رد شده', true, '۹ روز پیش', '۴ روز پیش'],
  ['مهندس داده', 'داده‌بان آتیه', 'ارزیابی اولیه', false, '۱۰ روز پیش', '۵ روز پیش'],
  ['توسعه‌دهنده سامانه‌های توزیع‌شده', 'استودیو فن‌آوا', 'در انتظار بررسی', true, '۱۲ روز پیش', ''],
  ['Backend Developer', 'راهکارهای پیوسته', 'انصراف داده شده', false, '۱۳ روز پیش', ''],
  ['DevOps Engineer', 'زیرساخت رویش', 'در انتظار بررسی', false, '۱۵ روز پیش', ''],
  ['مهندس نرم‌افزار ارشد', 'سامانه‌های هوشمند نارون', 'ارزیابی اولیه', false, '۱۷ روز پیش', '۱۶ روز پیش'],
  ['توسعه‌دهنده Python', 'راهکارهای پگاه', 'رد شده', true, '۱۸ روز پیش', '۱۷ روز پیش'],
  ['مهندس پایایی سامانه', 'پردازش گسترده رسا', 'در انتظار بررسی', true, '۱۹ روز پیش', ''],
  ['توسعه‌دهنده پلتفرم', 'همراهان ابر آریا', 'در انتظار بررسی', true, '۲۰ روز پیش', ''],
  ['مهندس نرم‌افزار بک‌اند', 'داده‌گستر آبان', 'ارزیابی اولیه', false, '۲۱ روز پیش', '۲۰ روز پیش'],
  ['سرپرست تیم نرم‌افزار', 'پرگار دیجیتال', 'در انتظار بررسی', false, '۲۲ روز پیش', ''],
  ['Backend Engineer', 'استودیو کادن', 'انصراف داده شده', true, '۲۳ روز پیش', ''],
  ['توسعه‌دهنده نرم‌افزار', 'شبکه هوشمند البرز', 'رد شده', true, '۲۴ روز پیش', '۲۳ روز پیش']
];

export function demoSnapshot(now = Date.now()) {
  const rows = sample.map(([title, company, stageTitle, isExpired, applicationTime, firstSeenTimeByEmployer], index) =>
    normalizeApplication({
      applicationId: sample.length - index, stageTitle, applicationTime, firstSeenTimeByEmployer,
      lastJobPostCheckTime: index % 3 === 0 ? 'دیروز' : '',
      job: { title, company, isExpired }
    }, isExpired ? 6 : 0, now));
  const records = mergeRows(rows, null, now);
  records[0].history = [{ at: now - 60 * 60 * 1000, type: 'stage', from: 'pending', to: 'screening' }];
  records[2].history = [
    { at: now - 90 * 60 * 1000, type: 'stage', from: 'pending', to: 'screening' },
    { at: now - 2 * 86_400_000, type: 'listing', closed: true }
  ];
  return { syncedAt: now, records, demo: true };
}
