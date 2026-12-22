import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

export type CustomerExportKey = { label: string; hash: string; ips: string[]; createdAt: string; expiresAt: string; enabled: boolean };
export const hashExportKey = (key: string) => createHash('sha256').update(key).digest('hex');

export function normalizeExportIp(ip: string): string {
  const value = ip.trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
  if (isIP(value) === 6) { try { return new URL('http://[' + value + ']').hostname.slice(1, -1); } catch { return ''; } }
  return value;
}

export function validExportIps(ips: string[]): boolean {
  return ips.length > 0 && ips.length <= 10 && ips.every(ip => isIP(normalizeExportIp(ip)) !== 0);
}

export function exportKeyActive(config: CustomerExportKey | null, now = Date.now()): boolean {
  return !!config?.enabled && Number.isFinite(Date.parse(config.expiresAt)) && Date.parse(config.expiresAt) > now;
}

export function allowCustomerExport(config: CustomerExportKey | null, auth: string | undefined, ip: string): boolean {
  if (!config || !exportKeyActive(config) || !auth?.startsWith('Bearer ') || !config.ips.includes(normalizeExportIp(ip))) return false;
  const key = auth.slice(7);
  if (!/^btt_customer_[0-9a-f]{64}$/.test(key) || !/^[0-9a-f]{64}$/.test(config.hash)) return false;
  return timingSafeEqual(Buffer.from(config.hash, 'hex'), Buffer.from(hashExportKey(key), 'hex'));
}
