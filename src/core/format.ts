import { Cause, Link, type Outage } from './types';
import type { Level, Summary, UseId } from './engine';

const two = (n: number) => String(n).padStart(2, '0');

export function clock(t: number): string {
  const d = new Date(t);
  const h = d.getHours();
  return `${h % 12 || 12}:${two(d.getMinutes())} ${h < 12 ? 'ص' : 'م'}`;
}

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);

export function dayName(t: number, now: number): string {
  const diff = Math.round((midnight(now) - midnight(t)) / 86_400_000);
  if (diff === 0) return 'النهارده';
  if (diff === 1) return 'امبارح';
  const d = new Date(t);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
export const shortDate = (t: number) => `${new Date(t).getDate()}/${new Date(t).getMonth() + 1}`;

export function duration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} ث`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 ? `${m} د ${s % 60} ث` : `${m} د`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} س ${m % 60} د` : `${h} س`;
}

export const ms = (n: number | null) => (n === null ? '–' : n < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n)));
export function pct(n: number | null): string {
  if (n === null) return '–';
  // Never round a line that did go down up to a perfect 100.
  const v = n >= 100 ? 100 : Math.min(99.99, n);
  return `${v >= 99 && v < 100 ? v.toFixed(2) : String(Math.round(v * 10) / 10)}%`;
}

export const linkName = (l: number) =>
  ({ [Link.none]: 'مفيش شبكة', [Link.wifi]: 'Wi‑Fi', [Link.cellular]: 'بيانات الموبايل', [Link.ethernet]: 'كابل', [Link.vpn]: 'VPN' })[l] ?? 'شبكة';

export function causeName(o: Pick<Outage, 'cause' | 'link'>): string {
  switch (o.cause) {
    case Cause.noNetwork: return 'الموبايل مش على أي شبكة';
    case Cause.router: return 'مفيش رد من الراوتر';
    case Cause.isp: return 'من شركة النت، الراوتر شغال';
    default: return o.link === Link.cellular ? 'من شبكة الموبايل' : 'مفيش رد من الإنترنت';
  }
}

export const levelName: Record<Level, string> = { good: 'ممتاز', fair: 'مقبول', bad: 'ضعيف', idle: '–' };
export const useName: Record<UseId, string> = {
  games: 'الألعاب الأونلاين',
  calls: 'مكالمات الفيديو',
  stream: 'مشاهدة الفيديو',
  browse: 'التصفح والسوشيال',
};

/** "3 مرات" with the right Arabic plural. */
export const times = (n: number) => (n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتين' : n <= 10 ? `${n} مرات` : `${n} مرة`);

/** Text to send to the internet provider. */
export function report(s: Summary, title: string, now: number): string {
  const line = s.outages.filter((o) => o.cause !== Cause.noNetwork);
  const rows = line.slice(0, 40).map((o) => {
    const len = o.end === null ? 'مستمر' : `${o.cut ? 'على الأقل ' : ''}${duration(o.end - o.start)}`;
    return `• ${new Date(o.start).getFullYear()}/${two(new Date(o.start).getMonth() + 1)}/${two(new Date(o.start).getDate())} ${clock(o.start)}، المدة ${len} (${causeName(o)})`;
  });
  return [
    `تقرير جودة الإنترنت – ${title}`,
    `وقت التقرير: ${dayName(now, now)} ${shortDate(now)} ${clock(now)}`,
    `مدة المراقبة: ${duration(s.watched)}`,
    '',
    `عدد مرات الانقطاع: ${line.length}`,
    `إجمالي وقت الانقطاع: ${duration(s.down)}`,
    `أطول انقطاع: ${duration(s.longest)}`,
    `نسبة ثبات الخط: ${pct(s.uptime)}`,
    `متوسط Ping: ${ms(s.ping)} ms`,
    `متوسط Jitter: ${ms(s.jitter)} ms`,
    ...(rows.length ? ['', 'تفاصيل الانقطاعات:', ...rows] : []),
    ...(line.length > 40 ? [`و${line.length - 40} انقطاع تاني`] : []),
    '',
    'من تطبيق Network Check',
  ].join('\n');
}
