import { requireNativeModule } from 'expo';

export type NetInfo = { link: number; gateway: string };

export interface Native {
  tcpPing(host: string, port: number, timeoutMs: number): Promise<number>;
  gatewayPing(timeoutMs: number): Promise<number>;
  dnsPing(timeoutMs: number): Promise<number>;
  netInfo(): NetInfo;
  /** Android only: the background service. */
  configure?(host: string, intervalMs: number, alerts: boolean): void;
  startMonitor?(): void;
  stopMonitor?(): void;
  isMonitoring?(): boolean;
  drain?(): string;
}

export const isDemo = false;
export default requireNativeModule<Native>('NetCheck');
