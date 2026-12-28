/**
 * Browsers cannot open raw connections, so the web build is a preview of the interface with
 * simulated measurements. The phones use native.ts.
 */
import type { Native } from './native';

export const isDemo = true;
const wait = (n: number) => new Promise((r) => setTimeout(r, n));
let drift = 0;
const sim = async (base: number, spread: number) => {
  drift = drift * 0.8 + (Math.random() - 0.5) * spread;
  const v = Math.max(base * 0.7, base + drift + Math.random() * spread * 0.6 + (Math.random() < 0.05 ? spread * 4 : 0));
  await wait(Math.min(v, 200));
  return Math.round(v * 10) / 10;
};
let rx = 0;
let tx = 0;
let last = Date.now();
const native: Native = {
  tcpPing: (host) => sim(host === '1.1.1.1' ? 27 : host === '8.8.8.8' ? 34 : host === '9.9.9.9' ? 58 : 46, 7),
  gatewayPing: () => sim(3, 1),
  dnsPing: () => sim(19, 4),
  netInfo: () => ({ link: 1, gateway: '192.168.1.1', net: 'w:Home' }),
  traffic: () => {
    const now = Date.now();
    const s = (now - last) / 1000;
    last = now;
    rx += s * (900_000 + Math.random() * 1_400_000);
    tx += s * (30_000 + Math.random() * 90_000);
    return [rx, tx];
  },
};
export default native;
