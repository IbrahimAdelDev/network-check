import { Cause, Link, type Outage } from './types';
import type { Level, Pattern, Summary, UseId } from './engine';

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
/** Keeps a number before its unit inside Arabic text. */
export const unit = (value: string, name: string) => `\u2066${value} ${name}\u2069`;
export function pct(n: number | null): string {
  if (n === null) return '–';
  // Never round a line that did go down up to a perfect 100.
  const v = n >= 100 ? 100 : Math.min(99.99, n);
  return `${v >= 99 && v < 100 ? v.toFixed(2) : String(Math.round(v * 10) / 10)}%`;
}

export const linkName = (l: number) =>
  ({ [Link.none]: 'مفيش شبكة', [Link.wifi]: 'Wi‑Fi', [Link.cellular]: 'بيانات الموبايل', [Link.ethernet]: 'كابل', [Link.vpn]: 'VPN' })[l] ?? 'شبكة';

/** Turns a network id into words. Ids are made in NetId.kt and NetCheckModule.swift. */
export function netName(id: string | undefined): string {
  const name = id?.slice(2) ?? '';
  switch (id?.[0]) {
    case 'w': return name;
    case 'g': return name ? `Wi‑Fi ${name}` : 'Wi‑Fi';
    case 'c': return name || 'بيانات الموبايل';
    case 'e': return 'كابل';
    case 'v': return 'VPN';
    default: return 'غير معروفة';
  }
}

/** A speed in bytes per second, as a number and its unit. */
export function speed(bytes: number | null): { value: string; unit: string } {
  if (bytes === null) return { value: '–', unit: '' };
  const kb = bytes / 1000;
  return kb < 1000 ? { value: String(Math.round(kb)), unit: 'KB/s' } : { value: (kb / 1000).toFixed(1), unit: 'MB/s' };
}

const PART = (h: number) => (h < 4 ? 'بالليل' : h < 12 ? 'الصبح' : h < 16 ? 'الضهر' : h < 19 ? 'العصر' : 'بالليل');
const hour12 = (h: number) => h % 12 || 12;

export function worstText(p: Pattern): { title: string; text: string } {
  if (!p.worst) return { title: 'مفيش وقت معين الخط بيضعف فيه', text: 'الجودة قريبة من بعضها طول اليوم.' };
  const { from, to, ping, cuts } = p.worst;
  const range = PART(from) === PART(to) ? `من ${hour12(from)} لـ ${hour12(to)} ${PART(from)}` : `من ${hour12(from)} ${PART(from)} لـ ${hour12(to)} ${PART(to)}`;
  const slow = ping !== null && p.usual !== null && ping > p.usual * 1.2;
  const why = [slow ? `الـ Ping بيوصل ${unit(ms(ping), 'ms')}، والمعتاد ${ms(p.usual)}` : '', cuts ? 'النت قطع في الوقت ده أكتر من يوم' : ''].filter(Boolean);
  return { title: `الخط بيضعف ${range}`, text: `${why.join('. ')}.` };
}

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
export function report(s: Summary, title: string, now: number, net?: string): string {
  const line = s.outages.filter((o) => o.cause !== Cause.noNetwork);
  const rows = line.slice(0, 40).map((o) => {
    const len = o.end === null ? 'مستمر' : `${o.cut ? 'على الأقل ' : ''}${duration(o.end - o.start)}`;
    return `• ${new Date(o.start).getFullYear()}/${two(new Date(o.start).getMonth() + 1)}/${two(new Date(o.start).getDate())} ${clock(o.start)}، المدة ${len} (${causeName(o)})`;
  });
  return [
    `تقرير جودة الإنترنت – ${title}`,
    `وقت التقرير: ${dayName(now, now)} ${shortDate(now)} ${clock(now)}`,
    ...(net ? [`الشبكة: ${netName(net)}`] : []),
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
