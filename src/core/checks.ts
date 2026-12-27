import { measure, type Level, type Live } from './engine';
import native, { isDemo } from './native';
import { Link } from './types';

export const SERVERS = [
  { name: 'Cloudflare', host: '1.1.1.1' },
  { name: 'Google', host: '8.8.8.8' },
  { name: 'YouTube', host: 'www.youtube.com' },
  { name: 'WhatsApp', host: 'web.whatsapp.com' },
  { name: 'Facebook', host: 'www.facebook.com' },
];

export type Step = { state: 'wait' | 'run' | 'ok' | 'warn' | 'fail' | 'skip'; ms?: number };
export type Path = { net: Step; router: Step; dns: Step; internet: Step };
export type Diagnosis = {
  path: Path;
  live: Live | null;
  servers: Record<string, number | undefined>;
  verdict: { level: Level; title: string; text: string } | null;
};

const waiting = (): Step => ({ state: 'wait' });
export const emptyDiagnosis = (): Diagnosis => ({
  path: { net: waiting(), router: waiting(), dns: waiting(), internet: waiting() },
  live: null,
  servers: {},
  verdict: null,
});

const pause = (n: number) => new Promise((r) => setTimeout(r, n));

/** Walks from the phone outwards and names the first place that fails. */
export async function diagnose(onChange: (d: Diagnosis) => void): Promise<void> {
  let d = emptyDiagnosis();
  const put = (patch: Partial<Diagnosis>) => onChange((d = { ...d, ...patch }));
  const step = (k: keyof Path, s: Step) => put({ path: { ...d.path, [k]: s } });

  step('net', { state: 'run' });
  await pause(350);
  const net = native.netInfo();
  step('net', { state: net.link === Link.none ? 'fail' : 'ok' });
  if (net.link === Link.none) {
    put({
      path: { ...d.path, router: { state: 'skip' }, dns: { state: 'skip' }, internet: { state: 'skip' } },
      verdict: { level: 'bad', title: 'الموبايل مش متصل بشبكة', text: 'افتح الواي فاي أو بيانات الموبايل، واتأكد إن وضع الطيران مقفول.' },
    });
    return;
  }

  const lan = net.link === Link.wifi || net.link === Link.ethernet;
  let router = -1;
  if (lan) {
    step('router', { state: 'run' });
    const tries: number[] = [];
    for (let i = 0; i < 5; i++) {
      tries.push(await native.gatewayPing(800));
      if (i === 1 && tries.every((x) => x < 0)) break;
    }
    const ok = tries.filter((x) => x >= 0).sort((a, b) => a - b);
    router = ok.length ? ok[Math.floor(ok.length / 2)] : -1;
    // Some routers never answer. That alone proves nothing until the internet fails too.
    step('router', router < 0 ? { state: 'skip' } : { state: router > 30 ? 'warn' : 'ok', ms: router });
  } else {
    step('router', { state: 'skip' });
  }

  step('dns', { state: 'run' });
  const dns = await native.dnsPing(2000);
  step('dns', dns < 0 ? { state: 'fail' } : { state: dns > 150 ? 'warn' : 'ok', ms: dns });

  step('internet', { state: 'run' });
  const pings: { ms: number }[] = [];
  for (let i = 0; i < 20; i++) {
    pings.push({ ms: await native.tcpPing('1.1.1.1', 443, 1500) });
    put({ live: measure(pings) });
    if (i === 3 && pings.every((p) => p.ms < 0)) break;
    await pause(80);
  }
  let live = measure(pings);
  let reached = live.ping !== null;
  if (!reached) reached = (await native.tcpPing('8.8.8.8', 443, 2000)) >= 0;
  step('internet', !reached ? { state: 'fail' } : { state: (live.loss ?? 0) > 3 || (live.ping ?? 999) > 200 ? 'warn' : 'ok', ms: live.ping ?? undefined });

  if (reached) {
    await Promise.all(
      SERVERS.map(async (s) => {
        // Best of three, so that one unlucky packet does not mark a site as down.
        let best = -1;
        for (let i = 0; i < 3; i++) {
          const x = await native.tcpPing(s.host, 443, 2500);
          if (x >= 0 && (best < 0 || x < best)) best = x;
        }
        put({ servers: { ...d.servers, [s.host]: best } });
      }),
    );
  }

  const down = SERVERS.filter((s) => d.servers[s.host] === -1).map((s) => s.name);
  const verdict = ((): Diagnosis['verdict'] => {
    if (!reached) {
      if (router >= 0) return { level: 'bad', title: 'المشكلة من شركة النت', text: 'الموبايل واصل للراوتر والراوتر بيرد، بس مفيش رد من الإنترنت. افصل الراوتر دقيقة وشغله، ولو فضلت المشكلة كلم الشركة.' };
      if (lan) return { level: 'bad', title: 'مفيش وصول للإنترنت', text: 'الراوتر مابيردش كمان. قرب من الراوتر، أو اقفل الواي فاي وافتحه، أو أعد تشغيل الراوتر.' };
      return { level: 'bad', title: 'مفيش رد من شبكة الموبايل', text: 'اتأكد من الباقة والتغطية، وجرب تشغل وضع الطيران وتقفله.' };
    }
    if (dns < 0) return { level: 'fair', title: 'النت شغال، بس الـ DNS مابيردش', text: 'المواقع ممكن ماتفتحش مع إن الخط سليم. جرب تغير الـ DNS في الراوتر إلى 1.1.1.1 أو 8.8.8.8.' };
    if (router > 30) return { level: 'fair', title: 'التأخير من الواي فاي نفسه', text: `الوصول للراوتر لوحده بياخد ${Math.round(router)} ms، والطبيعي أقل من 10. قرب من الراوتر أو استخدم شبكة 5GHz.` };
    if ((live.loss ?? 0) > 3) return { level: 'fair', title: 'فيه حزم بتضيع', text: `ضاع ${Math.round(live.loss!)}% من الحزم. ده بيقطّع المكالمات والألعاب حتى لو السرعة عالية.` };
    if ((live.jitter ?? 0) > 30) return { level: 'fair', title: 'الخط مش ثابت', text: `الـ Jitter وصل ${Math.round(live.jitter!)} ms. جرب توقف التحميلات على باقي الأجهزة وأعد الفحص.` };
    if (down.length) return { level: 'fair', title: `النت سليم، بس ${down.join(' و')} مابيردش`, text: 'المشكلة من الخدمة نفسها أو محجوبة على شبكتك، مش من الخط.' };
    if ((live.ping ?? 0) > 120) return { level: 'fair', title: 'النت ثابت بس بطيء في الرد', text: 'كويس للتصفح والفيديو، وهتحس بتأخير في الألعاب والمكالمات.' };
    return { level: 'good', title: 'كل حاجة شغالة تمام', text: 'الشبكة والـ DNS والإنترنت بيردوا بسرعة ومن غير حزم ضايعة.' };
  })();
  put({ verdict });
}

/* ---------- behaviour under load ---------- */

export const MAX_MB = 35;
export type Load = { phase: 'down' | 'up' | 'done'; down: number | null; up: number | null; idle: number | null; busy: number | null; failed?: boolean };

function transfer(up: number | null, bytes: number, live: Set<XMLHttpRequest>): Promise<number> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    live.add(x);
    x.timeout = 15_000;
    x.open(up === null ? 'GET' : 'POST', up === null ? `https://speed.cloudflare.com/__down?bytes=${bytes}` : 'https://speed.cloudflare.com/__up');
    // A blob stays on the native side, so the bytes do not slow the measurement down.
    if (up === null) x.responseType = 'blob';
    x.onload = () => {
      live.delete(x);
      const body = up === null ? (x.response as { close?: () => void } | null) : null;
      body?.close?.();
      if (x.status >= 200 && x.status < 300) resolve(bytes);
      else reject(new Error(String(x.status)));
    };
    x.onerror = x.ontimeout = x.onabort = () => {
      live.delete(x);
      reject(new Error('network'));
    };
    x.send(up === null ? undefined : '0'.repeat(bytes));
  });
}

/** Several transfers side by side for a few seconds, within a data budget. Gives Mbps. */
async function throughput(direction: 'down' | 'up', budget: number, onChange: (mbps: number) => void): Promise<number> {
  const live = new Set<XMLHttpRequest>();
  const began = Date.now();
  const limit = 7000;
  const done: { at: number; bytes: number }[] = [];
  let used = 0;
  let size = direction === 'down' ? 250_000 : 100_000;
  let error: unknown = null;
  const cut = setTimeout(() => live.forEach((x) => x.abort()), limit + 1500);
  const rate = () => {
    if (!done.length) return 0;
    const seconds = Math.max(0.2, (done[done.length - 1].at - began) / 1000);
    return (done.reduce((a, b) => a + b.bytes, 0) * 8) / 1e6 / seconds;
  };
  const lane = async () => {
    while (Date.now() - began < limit && used + size <= budget) {
      const bytes = size;
      used += bytes;
      const t = Date.now();
      try {
        await transfer(direction === 'down' ? null : 1, bytes, live);
      } catch (e) {
        error = e;
        return;
      }
      done.push({ at: Date.now(), bytes });
      if (Date.now() - t < 700) size = Math.min(size * 2, direction === 'down' ? 4_000_000 : 1_000_000);
      onChange(rate());
    }
  };
  await Promise.all([lane(), lane(), lane(), lane()]);
  clearTimeout(cut);
  if (!done.length) throw error ?? new Error('network');
  return rate();
}

/** Speed, and what heavy use does to the ping: the usual reason games lag while someone downloads. */
export async function loadTest(onChange: (l: Load) => void): Promise<void> {
  let l: Load = { phase: 'down', down: null, up: null, idle: null, busy: null };
  const put = (p: Partial<Load>) => onChange((l = { ...l, ...p }));
  put({});
  const quiet: { ms: number }[] = [];
  for (let i = 0; i < 8; i++) quiet.push({ ms: await native.tcpPing('1.1.1.1', 443, 1500) });
  put({ idle: measure(quiet).ping });

  if (isDemo) {
    for (let i = 1; i <= 12; i++) { await pause(160); put({ down: 29.4 * Math.min(1, i / 8) + Math.random() }); }
    put({ phase: 'up' });
    for (let i = 1; i <= 8; i++) { await pause(160); put({ up: 6.1 * Math.min(1, i / 5) }); }
    put({ busy: 96, phase: 'done' });
    return;
  }

  let watching = true;
  const busy: { ms: number }[] = [];
  const watcher = (async () => {
    await pause(800);
    while (watching) {
      busy.push({ ms: await native.tcpPing('1.1.1.1', 443, 2000) });
      put({ busy: measure(busy).ping });
      await pause(200);
    }
  })();
  try {
    put({ down: await throughput('down', 25e6, (down) => put({ down })) });
    put({ phase: 'up' });
    put({ up: await throughput('up', 10e6, (up) => put({ up })) });
  } catch {
    put({ failed: true });
  }
  watching = false;
  await watcher;
  put({ phase: 'done' });
}

export function loadLevel(l: Load): Level {
  if (l.idle === null || l.busy === null) return 'idle';
  const extra = l.busy - l.idle;
  return extra < 40 ? 'good' : extra < 150 ? 'fair' : 'bad';
}
