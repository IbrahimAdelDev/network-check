/** Numbers are shared with Prober.kt and NetCheckModule.swift. */
export const Link = { none: 0, wifi: 1, cellular: 2, ethernet: 3, vpn: 4 } as const;
export const Cause = { online: 0, noNetwork: 1, router: 2, isp: 3, unknown: 4 } as const;

export type Sample = {
  /** Time in ms. */
  t: number;
  /** Ping in ms, or -1 when the packet was lost. */
  ms: number;
  link: number;
  /** 0 = online. Anything else = no internet, and where it stopped. */
  cause: number;
  /** Which network, such as "w:Home" or "c:Vodafone". See netName() in format.ts. */
  net?: string;
};

export type Outage = {
  start: number;
  /** null while it is still going on. */
  end: number | null;
  cause: number;
  link: number;
  net?: string;
  /** Monitoring stopped before the internet came back, so the real end is unknown. */
  cut?: boolean;
};

export type Hour = {
  /** Answers, their total, and the sum and count of the differences between neighbours (jitter). */
  n: number;
  sum: number;
  dsum: number;
  dn: number;
  lost: number;
  /** Time watched and time without internet, in ms. */
  watched: number;
  down: number;
};

export type Hours = Record<string, Hour>;

export type Data = {
  recent: Sample[];
  hours: Hours;
  /** The same hours, kept apart for each network. */
  nets: Record<string, Hours>;
  outages: Outage[];
  /** Offline samples in a row that have not been confirmed as an outage yet. */
  pending: Sample[];
};

export type ThemeChoice = 'auto' | 'light' | 'dark';

export type Settings = {
  theme: ThemeChoice;
  interval: number;
  host: string;
  alerts: boolean;
  /** Alert when the ping stays above this. 0 = off. */
  pingLimit: number;
  /** Start again after the phone restarts. */
  autoStart: boolean;
};
