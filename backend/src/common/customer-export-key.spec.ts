import { allowCustomerExport, hashExportKey, validExportIps } from './customer-export-key';

describe('External customer export access', () => {
  const key = 'btt_customer_' + 'a'.repeat(64);
  const config = { enabled: true, label: 'partner', ips: ['203.0.113.7'], createdAt: '2026-12-22', expiresAt: new Date(Date.now()+86400_000).toISOString(), hash: hashExportKey(key) };
  it('requires both the valid key and the configured server IP', () => {
    expect(allowCustomerExport(config, 'Bearer ' + key, '203.0.113.7')).toBe(true);
    expect(allowCustomerExport(config, 'Bearer ' + key, '::ffff:203.0.113.7')).toBe(true);
    expect(allowCustomerExport(config, 'Bearer ' + key, '203.0.113.8')).toBe(false);
    expect(allowCustomerExport(config, 'Bearer ' + key + 'wrong', '203.0.113.7')).toBe(false);
    expect(allowCustomerExport(config, undefined, '203.0.113.7')).toBe(false);
    expect(allowCustomerExport({ ...config, expiresAt: '2000-01-01T00:00:00Z' }, 'Bearer ' + key, '203.0.113.7')).toBe(false);
    expect(allowCustomerExport({ ...config, enabled: false }, 'Bearer ' + key, '203.0.113.7')).toBe(false);
  });
  it('requires explicit valid IPs', () => {
    expect(validExportIps([])).toBe(false);
    expect(validExportIps(['example.com'])).toBe(false);
    expect(validExportIps(['203.0.113.7'])).toBe(true);
  });
});
