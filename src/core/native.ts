import { requireNativeModule } from 'expo';

export type NetInfo = { link: number; gateway: string; net: string };

export interface Native {
  tcpPing(host: string, port: number, timeoutMs: number): Promise<number>;
  gatewayPing(timeoutMs: number): Promise<number>;
  dnsPing(timeoutMs: number): Promise<number>;
  netInfo(): NetInfo;
  /** Bytes [received, sent] by the whole phone since it was switched on. */
  traffic(): number[];
  /** Android only: the background service. */
  configure?(host: string, intervalMs: number, alerts: boolean, pingLimit: number, autoStart: boolean): void;
  startMonitor?(): void;
  stopMonitor?(): void;
  isMonitoring?(): boolean;
  drain?(): string;
  canReadWifi?(): boolean;
  pinWidget?(): boolean;
}

export const isDemo = false;
export default requireNativeModule<Native>('NetCheck');
