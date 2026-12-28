import { emptyData, ingest, HOUR, DAY } from './engine';
import type { Data, Sample } from './types';

/** Sample history for the web preview only. */
export function demoData(now: number): Data {
  const cuts = [
    [0.13, 190, 3], [0.31, 48, 3], [1.4, 1260, 3], [1.52, 95, 2], [2.7, 340, 3], [4.2, 25, 3], [4.25, 610, 3], [6.1, 150, 2],
  ].map(([days, sec, cause]) => ({ a: now - days * DAY, b: now - days * DAY + sec * 1000, cause }));
  const out: Sample[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let drift = 0;
  for (let t = now - 6.6 * DAY; t < now - 3000; t += t > now - HOUR ? 5000 : 20_000) {
    const cut = cuts.find((c) => t >= c.a && t < c.b);
    const hour = new Date(t).getHours();
    const weekday = new Date(t).getDay();
    const work = hour >= 10 && hour < 17 && weekday !== 5 && weekday !== 6 && now - t > 3 * HOUR;
    const road = !work && (hour === 9 || hour === 17) && now - t > 3 * HOUR;
    const busy = work ? 0 : hour >= 20 ? 22 : hour >= 17 ? 10 : 0;
    drift = drift * 0.9 + (rnd() - 0.5) * 4;
    const ms = (work ? 14 : road ? 48 : 25) + busy + drift + rnd() * (5 + busy / 3) + (rnd() < 0.03 ? 40 * rnd() : 0);
    out.push({ t, link: road ? 2 : 1, net: work ? 'w:Office' : road ? 'c:Vodafone' : 'w:Home', cause: cut ? cut.cause : 0, ms: cut || rnd() < 0.003 ? -1 : Math.round(ms * 10) / 10 });
  }
  return ingest(emptyData(), out, 20_000);
}
