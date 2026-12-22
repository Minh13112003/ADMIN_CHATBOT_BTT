import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { CustomerExportController } from './customer-export.controller';
import { hashExportKey } from '../common/customer-export-key';

describe('Customer export controller', () => {
  const key = 'btt_customer_' + 'a'.repeat(64);
  const config = { enabled: true, label: 'Partner', hash: hashExportKey(key), ips: ['203.0.113.7'], createdAt: '2026-12-22', expiresAt: new Date(Date.now()+86400_000).toISOString() };
  const make = () => {
    const prisma = {
      appSetting: { findUnique: jest.fn().mockResolvedValue({ value: JSON.stringify(config) }), upsert: jest.fn().mockResolvedValue({}) },
      customer: { findMany: jest.fn().mockResolvedValue([
        { id: 'c1', name: 'Test', phone: '0900000001', phoneVerified: false, updatedAt: new Date(), identities: [{ channel: 'WEB' }, { channel: 'WEB' }] },
        { id: 'c2', name: 'Test 2', phone: '0900000002', phoneVerified: true, updatedAt: new Date(), identities: [] },
      ]) },
    };
    return { prisma, controller: new CustomerExportController(prisma as never, {} as never) };
  };
  it('rejects incorrect IP before querying customer data', async () => {
    const { controller, prisma } = make();
    await expect(controller.customers('Bearer ' + key, { ip: '203.0.113.8' } as never, {})).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.customer.findMany).not.toHaveBeenCalled();
  });
  it('issues a random key, stores only its hash, and sets the selected expiry', async () => {
    const { controller, prisma } = make();
    const result = await controller.createKey({ id: 'admin' } as never, { label: 'Partner', ips: ['203.0.113.7'], days: 30 }, { secure: true } as never);
    const stored = JSON.parse(prisma.appSetting.upsert.mock.calls[0][0].create.value);
    expect(stored.hash).toBe(hashExportKey(result.apiKey));
    expect(JSON.stringify(stored)).not.toContain(result.apiKey);
    expect(Date.parse(result.expiresAt) - Date.now()).toBeGreaterThan(29 * 86400_000);
  });
  it('rejects non-HTTPS production access before reading data', async () => {
    const { controller, prisma } = make();
    const env = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      await expect(controller.customers('Bearer ' + key, { ip: '203.0.113.7', secure: false } as never, {})).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.appSetting.findUnique).not.toHaveBeenCalled();
    } finally { process.env.NODE_ENV = env; }
  });
  it('only returns selected fields and a bounded cursor page', async () => {
    const { controller, prisma } = make();
    const result = await controller.customers('Bearer ' + key, { ip: '203.0.113.7' } as never, { limit: 1 });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: 'c1', phone: '0900000001', channels: ['WEB'] });
    expect(result.items[0]).not.toHaveProperty('identities');
    expect(result.nextCursor).toBe('c1');
    expect(prisma.customer.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { phone: { not: null } }, take: 2 }));
    expect(await controller.settings()).not.toHaveProperty('hash');
  });
});
