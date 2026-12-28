import type { Bucket, Pattern, Summary } from './engine';
import { causeName, clock, duration, ms, netName, pct, shortDate, worstText } from './format';
import { Cause } from './types';

export type ReportInput = {
  s: Summary;
  bars: Bucket[];
  unit: 'hour' | 'day';
  worst: Pattern;
  /** The network `worst` was worked out for. */
  worstNet?: string;
  period: string;
  net?: string;
  now: number;
};

const ROWS = 200;
/** Network names come from outside, so they are text, never markup. */
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ltr = (t: string) => `<bdi dir="ltr">${t}</bdi>`;
const date = (t: number) => {
  const d = new Date(t);
  return ltr(`${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`);
};

function chart(bars: Bucket[], unit: 'hour' | 'day'): string {
  const W = 700;
  const H = 150;
  const max = Math.max(...bars.map((b) => b.ping ?? 0));
  if (!max) return '';
  const step = W / bars.length;
  const width = Math.min(44, step * 0.7);
  const every = Math.ceil(bars.length / 8);
  return `<h2>متوسط Ping ${unit === 'day' ? 'كل يوم' : 'كل ساعة'} (ms)</h2>
<svg viewBox="0 0 ${W} ${H + 46}" width="100%">${bars
    .map((b, i) => {
      const x = W - (i + 0.5) * step;
      const h = b.ping === null ? 2 : Math.max(4, (b.ping / max) * (H - 18));
      const name = unit === 'day' ? shortDate(b.t) : `${new Date(b.t).getHours()}:00`;
      return `<rect x="${x - width / 2}" y="${H - h}" width="${width}" height="${h}" rx="4" fill="${b.ping === null ? '#d8dee6' : '#0a60d6'}"/>${
        b.ping !== null && bars.length <= 14 ? `<text x="${x}" y="${H - h - 5}">${ms(b.ping)}</text>` : ''
      }${b.cuts ? `<circle cx="${x}" cy="${H + 11}" r="4" fill="#c2212a"/>` : ''}${
        i % every === 0 ? `<text x="${x}" y="${H + 36}">${name}</text>` : ''
      }`;
    })
    .join('')}</svg><p class="note">النقطة الحمراء: حصل انقطاع في هذا الوقت.</p>`;
}

export function reportHtml({ s, bars, unit, worst, worstNet, period, net, now }: ReportInput): string {
  const line = s.outages.filter((o) => o.cause !== Cause.noNetwork);
  const fact = (label: string, value: string) => `<div><span>${label}</span><b>${value}</b></div>`;
  const rows = line.slice(0, ROWS).map((o) => {
    const len = o.end === null ? 'مستمر' : `${o.cut ? 'على الأقل ' : ''}${duration(o.end - o.start)}`;
    return `<tr><td>${date(o.start)}</td><td>${clock(o.start)}</td><td>${o.end === null ? '–' : clock(o.end)}</td><td>${len}</td><td>${esc(causeName(o))}</td>${net ? '' : `<td>${esc(netName(o.net))}</td>`}</tr>`;
  });
  const w = worst.worst ? worstText(worst) : null;
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>
@page{size:A4;margin:16mm 14mm}
*{box-sizing:border-box}
body{margin:0;font:12pt/1.55 sans-serif;color:#0c1116;-webkit-print-color-adjust:exact}
h1{font-size:21pt;margin:0 0 2pt}h2{font-size:14pt;margin:18pt 0 6pt}p{margin:0 0 4pt}
.top{border-bottom:2pt solid #0a60d6;padding-bottom:10pt}
.facts{display:flex;flex-wrap:wrap;margin-top:12pt}
.facts div{width:33.33%;padding:5pt 0}.facts span{display:block;color:#56606b;font-size:11pt}.facts b{font-size:16pt}
svg text{font:12px sans-serif;fill:#3a4550;text-anchor:middle}
.note{color:#56606b;font-size:11pt}
table{width:100%;border-collapse:collapse;font-size:11pt}
th{text-align:right;color:#56606b;border-bottom:1pt solid #9aa5b1;padding:5pt 4pt}
td{border-bottom:.5pt solid #d8dee6;padding:5pt 4pt}tr{break-inside:avoid}thead{display:table-header-group}
</style></head><body>
<div class="top"><h1>تقرير جودة الإنترنت</h1>
<p>${period}${net ? `، شبكة ${esc(netName(net))}` : '، كل الشبكات'}</p>
<p class="note">وقت التقرير: ${date(now)} ${clock(now)}</p></div>
<div class="facts">
${fact('عدد مرات الانقطاع', String(line.length))}
${fact('إجمالي وقت الانقطاع', line.length ? duration(s.down) : '–')}
${fact('أطول انقطاع', line.length ? duration(s.longest) : '–')}
${fact('ثبات الخط', ltr(pct(s.uptime)))}
${fact('متوسط Ping', ltr(`${ms(s.ping)} ms`))}
${fact('متوسط Jitter', ltr(`${ms(s.jitter)} ms`))}
</div>
${w ? `<h2>أسوأ وقت في اليوم${worstNet ? ` (${esc(netName(worstNet))})` : ''}</h2><p>${esc(w.title)}. ${esc(w.text)}</p>` : ''}
${chart(bars, unit)}
<h2>تفاصيل الانقطاعات</h2>
${
  rows.length
    ? `<table><thead><tr><th>التاريخ</th><th>من</th><th>إلى</th><th>المدة</th><th>السبب</th>${net ? '' : '<th>الشبكة</th>'}</tr></thead><tbody>${rows.join('')}</tbody></table>${line.length > ROWS ? `<p class="note">و${line.length - ROWS} انقطاع آخر غير معروض.</p>` : ''}`
    : '<p>لم يحدث أي انقطاع في هذه الفترة.</p>'
}
<p class="note" style="margin-top:16pt">مدة المراقبة ${duration(s.watched)}. القياس تلقائي على الموبايل بتطبيق Network Check. الانقطاع = فشل قياسين متتاليين مع سيرفرين مختلفين.</p>
</body></html>`;
}
