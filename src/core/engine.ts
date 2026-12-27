import { Cause, Link, type Data, type Hour, type Outage, type Sample } from './types';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
const RECENT = 720;
const KEEP_DAYS = 31;

export const emptyData = (): Data => ({ recent: [], hours: {}, outages: [], pending: [] });
const emptyHour = (): Hour => ({ n: 0, sum: 0, dsum: 0, dn: 0, lost: 0, watched: 0, down: 0 });

export const isOffline = (s: Sample) => s.cause !== Cause.online;

/** Longest silence between two samples that still counts as watching. */
export const gapLimit = (interval: number) => Math.max(30_000, interval * 4);

/** Reads the log written by MonitorService. */
export function parseLog(text: string): Sample[] {
  const out: Sample[] = [];
  for (const line of text.split('\n')) {
    const [t, ms, link, cause] = line.split(',').map(Number);
    if (t > 0 && [ms, link, cause].every(Number.isFinite)) out.push({ t, ms, link, cause });
  }
  return out;
}

const hourKey = (t: number) => String(Math.floor(t / HOUR) * HOUR);

/** Adds the time between two samples to the hours it falls in. */
function addTime(hours: Data['hours'], from: number, to: number, down: boolean) {
  let a = from;
  while (a < to) {
    const b = Math.min(to, (Math.floor(a / HOUR) + 1) * HOUR);
    const h = (hours[hourKey(a)] ??= emptyHour());
    h.watched += b - a;
    if (down) h.down += b - a;
    a = b;
  }
}

function commonCause(samples: Sample[]): number {
  const votes = new Map<number, number>();
  for (const s of samples) votes.set(s.cause, (votes.get(s.cause) ?? 0) + 1);
  return [...votes].sort((a, b) => b[1] - a[1])[0][0];
}

/**
 * Folds new samples into the record. One failed sample is a lost packet; two offline samples in a
 * row are an outage, dated from the first of them. A phone that was not on any network says nothing
 * about the line, so that time is left out of the uptime.
 */
export function ingest(data: Data, samples: Sample[], interval: number): Data {
  if (!samples.length) return data;
  const hours = { ...data.hours };
  const outages = data.outages.map((o) => ({ ...o }));
  let recent = data.recent.slice();
  let pending = data.pending.slice();
  const touched = new Set<string>();
  const hourAt = (t: number) => {
    const k = hourKey(t);
    if (!touched.has(k)) {
      hours[k] = { ...(hours[k] ?? emptyHour()) };
      touched.add(k);
    }
    return hours[k];
  };

  for (const s of samples) {
    const prev = recent[recent.length - 1];
    if (prev && s.t <= prev.t) continue;
    const gap = !prev || s.t - prev.t > gapLimit(interval);
    let open: Outage | undefined = outages[outages.length - 1];
    if (open?.end !== null) open = undefined;

    if (gap) {
      if (open && prev) {
        open.end = prev.t;
        open.cut = true;
        open = undefined;
      }
      pending = [];
    } else if (prev && prev.cause !== Cause.noNetwork) {
      hourAt(prev.t);
      hourAt(s.t);
      addTime(hours, prev.t, s.t, isOffline(prev));
    }

    const h = hourAt(s.t);
    if (isOffline(s)) {
      pending.push(s);
      if (!open && pending.length === 2) {
        outages.push({ start: pending[0].t, end: null, cause: commonCause(pending), link: pending[0].link });
      } else if (open && pending.length <= 200) {
        open.cause = commonCause(pending);
      }
      if (pending.length > 200) pending = pending.slice(0, 200);
    } else {
      if (open) open.end = s.t;
      pending = [];
      if (s.ms >= 0) {
        h.n++;
        h.sum += s.ms;
        if (!gap && prev && prev.ms >= 0) {
          h.dsum += Math.abs(s.ms - prev.ms);
          h.dn++;
        }
      } else {
        h.lost++;
      }
    }
    recent.push(s);
  }

  recent = recent.slice(-RECENT);
  const oldest = recent[recent.length - 1].t - KEEP_DAYS * DAY;
  for (const k of Object.keys(hours)) if (Number(k) < oldest) delete hours[k];
  return { recent, hours, pending, outages: outages.filter((o) => (o.end ?? Infinity) > oldest).slice(-2000) };
}

/** Called when the user stops monitoring: an open outage ends at the last thing we know. */
export function closeOpen(data: Data): Data {
  const last = data.outages[data.outages.length - 1];
  const seen = data.recent[data.recent.length - 1];
  if (!last || last.end !== null || !seen) return { ...data, pending: [] };
  return { ...data, pending: [], outages: [...data.outages.slice(0, -1), { ...last, end: seen.t, cut: true }] };
}

export type Live = { ping: number | null; jitter: number | null; loss: number | null; min: number; max: number; n: number };

/** Ping, jitter and loss over a list of samples. Jitter = mean difference between neighbours. */
export function measure(samples: { ms: number }[]): Live {
  const ok = samples.filter((s) => s.ms >= 0).map((s) => s.ms);
  let dsum = 0;
  let dn = 0;
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].ms >= 0 && samples[i - 1].ms >= 0) {
      dsum += Math.abs(samples[i].ms - samples[i - 1].ms);
      dn++;
    }
  }
  return {
    ping: ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null,
    jitter: dn ? dsum / dn : null,
    loss: samples.length ? ((samples.length - ok.length) / samples.length) * 100 : null,
    min: ok.length ? Math.min(...ok) : 0,
    max: ok.length ? Math.max(...ok) : 0,
    n: samples.length,
  };
}

export type Level = 'good' | 'fair' | 'bad' | 'idle';

/** Limits for each use: [ping, jitter, loss%] that is good, then that is still acceptable. */
const USES = [
  { id: 'games', good: [60, 12, 1], fair: [110, 30, 3] },
  { id: 'calls', good: [150, 30, 1.5], fair: [300, 50, 5] },
  { id: 'stream', good: [250, 80, 3], fair: [500, 150, 8] },
  { id: 'browse', good: [300, 120, 4], fair: [700, 300, 12] },
] as const;
export type UseId = (typeof USES)[number]['id'];

const within = (m: Live, lim: readonly number[]) =>
  (m.ping ?? 0) <= lim[0] && (m.jitter ?? 0) <= lim[1] && (m.loss ?? 0) <= lim[2];

export function uses(m: Live): { id: UseId; level: Level }[] {
  return USES.map((u) => ({
    id: u.id,
    level: m.n < 3 ? 'idle' : m.ping === null ? 'bad' : within(m, u.good) ? 'good' : within(m, u.fair) ? 'fair' : 'bad',
  }));
}

/** Overall level of the line: good enough for calls, usable, or poor. */
export function level(m: Live): Level {
  if (!m.n) return 'idle';
  if (m.ping === null) return 'bad';
  if (within(m, [100, 25, 1.5])) return 'good';
  return within(m, [250, 60, 6]) ? 'fair' : 'bad';
}

export const outageLength = (o: Outage, now: number) => (o.end ?? now) - o.start;

export type Bucket = { t: number; ping: number | null; watched: number; down: number; cuts: number };

/** Hour or day columns ending now, in local time. */
export function buckets(data: Data, unit: 'hour' | 'day', count: number, now: number): Bucket[] {
  const edges: number[] = [];
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  if (unit === 'day') d.setHours(0);
  for (let i = count - 1; i >= 0; i--) {
    const e = new Date(d);
    if (unit === 'hour') e.setTime(d.getTime() - i * HOUR);
    else e.setDate(d.getDate() - i);
    edges.push(e.getTime());
  }
  const out = edges.map((t) => ({ t, sum: 0, n: 0, watched: 0, down: 0, cuts: 0 }));
  const at = (t: number) => {
    for (let i = out.length - 1; i >= 0; i--) if (t >= out[i].t) return out[i];
    return undefined;
  };
  for (const [k, h] of Object.entries(data.hours)) {
    const b = at(Number(k));
    if (!b) continue;
    b.sum += h.sum;
    b.n += h.n;
    b.watched += h.watched;
    b.down += h.down;
  }
  for (const o of data.outages) {
    const b = o.cause !== Cause.noNetwork ? at(o.start) : undefined;
    if (b) b.cuts++;
  }
  return out.map(({ t, sum, n, watched, down, cuts }) => ({ t, watched, down, cuts, ping: n ? sum / n : null }));
}

export type Summary = {
  outages: Outage[];
  /** Outages of the line itself, without the times the phone was on no network. */
  cuts: number;
  down: number;
  longest: number;
  uptime: number | null;
  watched: number;
  ping: number | null;
  jitter: number | null;
};

export function summary(data: Data, from: number, now: number): Summary {
  const outages = data.outages.filter((o) => (o.end ?? now) > from).reverse();
  const line = outages.filter((o) => o.cause !== Cause.noNetwork);
  const t = emptyHour();
  for (const [k, h] of Object.entries(data.hours)) {
    if (Number(k) + HOUR <= from) continue;
    for (const f of Object.keys(t) as (keyof Hour)[]) t[f] += h[f];
  }
  const lengths = line.map((o) => (o.end ?? now) - Math.max(o.start, from));
  return {
    outages,
    cuts: line.length,
    down: lengths.reduce((a, b) => a + b, 0),
    longest: Math.max(0, ...lengths),
    uptime: t.watched > 0 ? (1 - t.down / t.watched) * 100 : null,
    watched: t.watched,
    ping: t.n ? t.sum / t.n : null,
    jitter: t.dn ? t.dsum / t.dn : null,
  };
}

export const isLan = (link: number) => link === Link.wifi || link === Link.ethernet;
