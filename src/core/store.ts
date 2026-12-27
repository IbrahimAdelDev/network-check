import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { demoData } from './demo';
import { closeOpen, emptyData, ingest, isLan, parseLog } from './engine';
import native, { isDemo, type NetInfo } from './native';
import { Cause, Link, type Data, type Sample, type Settings } from './types';

export type State = {
  ready: boolean;
  running: boolean;
  data: Data;
  settings: Settings;
  net: NetInfo;
  now: number;
};

const KEY_DATA = 'netcheck.data.v1';
const KEY_SETTINGS = 'netcheck.settings.v1';
const TIMEOUT = 2000;
/** Android measures in a service that outlives the app. Elsewhere the loop below does it. */
const service = typeof native.startMonitor === 'function';
export const worksInBackground = service;

let state: State = {
  ready: false,
  running: false,
  data: emptyData(),
  settings: { theme: 'auto', interval: 5000, host: '1.1.1.1', alerts: true },
  net: { link: Link.wifi, gateway: '' },
  now: Date.now(),
};
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const useStore = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );

/* ---------- saving ---------- */

let savedAt = 0;
let dirty = false;
function save(force = false) {
  dirty = true;
  if (isDemo || (!force && Date.now() - savedAt < 10_000)) return;
  dirty = false;
  savedAt = Date.now();
  AsyncStorage.setItem(KEY_DATA, JSON.stringify(state.data)).catch(() => {});
}

function add(samples: Sample[]) {
  if (!samples.length) return;
  set({ data: ingest(state.data, samples, state.settings.interval) });
  save(samples.length > 20);
}

/* ---------- measuring in the app (iOS and the web preview) ---------- */

let loopId = 0;
async function loop(id: number) {
  let routerAnswers = false;
  let failures = 0;
  for (let i = 0; id === loopId; i++) {
    const { host, interval } = state.settings;
    const t = Date.now();
    const net = native.netInfo();
    if (i % 60 === 0) routerAnswers = isLan(net.link) && (await native.gatewayPing(700)) >= 0;
    const ms = net.link === Link.none ? -1 : await native.tcpPing(host, 443, TIMEOUT);
    let cause: number = Cause.online;
    if (ms < 0) {
      const backup = host === '8.8.8.8' ? '1.1.1.1' : '8.8.8.8';
      if (net.link === Link.none) cause = Cause.noNetwork;
      else if ((await native.tcpPing(backup, 443, TIMEOUT)) >= 0) cause = Cause.online;
      else if (!isLan(net.link)) cause = Cause.unknown;
      else if ((await native.gatewayPing(700)) >= 0) cause = Cause.isp;
      else cause = routerAnswers ? Cause.router : Cause.unknown;
    }
    if (id !== loopId) return;
    failures = cause ? failures + 1 : 0;
    add([{ t, ms, link: net.link, cause }]);
    const pause = failures > 0 && failures <= 10 ? 1000 : isDemo ? 1500 : interval;
    await new Promise((r) => setTimeout(r, pause));
  }
}

/* ---------- controls ---------- */

export async function start() {
  if (state.running) return;
  if (service) {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      // Monitoring works without it, but then nothing can tell the user about an outage.
      await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS').catch(() => {});
    }
    configure();
    native.startMonitor!();
    startedAt = Date.now();
  } else {
    loop(++loopId);
  }
  set({ running: true });
}

export function stop() {
  if (service) {
    startedAt = 0;
    native.stopMonitor!();
    add(parseLog(native.drain!()));
  } else {
    loopId++;
  }
  set({ running: false, data: closeOpen(state.data) });
  save(true);
}

function configure() {
  const { host, interval, alerts } = state.settings;
  native.configure?.(host, interval, alerts);
}

export function update(patch: Partial<Settings>) {
  set({ settings: { ...state.settings, ...patch } });
  configure();
  if (!isDemo) AsyncStorage.setItem(KEY_SETTINGS, JSON.stringify(state.settings)).catch(() => {});
}

export function clearHistory() {
  if (service) native.drain!();
  set({ data: emptyData() });
  save(true);
}

/* ---------- once a second while the app is open ---------- */

let startedAt = 0;
function tick() {
  if (AppState.currentState === 'background') return;
  const patch: Partial<State> = { now: Date.now(), net: native.netInfo() };
  if (service) {
    add(parseLog(native.drain!()));
    // The service can also be stopped from its notification. Give a new one time to come up.
    const running = native.isMonitoring!() || Date.now() - startedAt < 4000;
    if (state.running && !running) patch.data = closeOpen(state.data);
    patch.running = running;
  }
  set(patch);
}

export async function boot() {
  if (state.ready) return;
  let data = state.data;
  let settings = state.settings;
  if (isDemo) {
    data = demoData(Date.now());
  } else {
    try {
      const [d, s] = await Promise.all([AsyncStorage.getItem(KEY_DATA), AsyncStorage.getItem(KEY_SETTINGS)]);
      if (d) data = { ...data, ...JSON.parse(d) };
      if (s) settings = { ...settings, ...JSON.parse(s) };
    } catch {
      // A damaged save must not stop the app from opening.
    }
  }
  set({ data, settings, ready: true });
  configure();
  tick();
  setInterval(tick, 1000);
  AppState.addEventListener('change', (s) => {
    if (s === 'active') tick();
    else if (dirty) save(true);
  });
  if (!service && (isDemo || Platform.OS === 'ios')) start();
}
