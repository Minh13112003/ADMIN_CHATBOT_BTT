import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import type { PrismaService } from '../prisma/prisma.service';
import type { AttachmentsService } from './attachments.service';
import type { StorageService } from './storage.service';
import { TourLibraryController } from './tour-library.controller';

describe('TourLibraryController', () => {
  function fixture() {
    const metadata = new Map<string, string>();
    const files = new Set<string>();
    const appSetting = {
      upsert: jest.fn(async ({ where, create }: { where: { key: string }; create: { value: string } }) => {
        if (!metadata.has(where.key)) metadata.set(where.key, create.value);
        return { value: metadata.get(where.key) };
      }),
      findUnique: jest.fn(async ({ where }: { where: { key: string } }) =>
        metadata.has(where.key) ? { value: metadata.get(where.key) } : null),
    };
    const storage = {
      laODia: true,
      tepODia: jest.fn(async (path: string) => files.has(path) ? { root: '/data/files', rel: path } : null),
      upload: jest.fn(async (path: string) => { files.add(path); }),
    };
    const attachments = {
      chuanBi: jest.fn(async (file: Express.Multer.File) => ({
        data: file.buffer, name: file.originalname, type: 'application/pdf', ext: 'pdf',
      })),
    };
    const config = new ConfigService({ JWT_SECRET: 'test-key', FRONTEND_URL: 'https://chat.example' });
    const controller = new TourLibraryController(
      { appSetting } as unknown as PrismaService, storage as unknown as StorageService,
      attachments as unknown as AttachmentsService, config,
    );
    const pdf = { originalname: 'Lịch tour.pdf', buffer: Buffer.from('%PDF-example') } as Express.Multer.File;
    return { controller, storage, pdf };
  }

  it('reuses a blob while keeping independent folder entries and the original name', async () => {
    const { controller, storage, pdf } = fixture();
    const folderA = await controller.upload(pdf, 'Nhật Bản / Tháng 2');
    const folderB = await controller.upload(pdf, 'Tour Tết');
    expect(await controller.upload(pdf, 'Nhật Bản/Tháng 2')).toEqual(folderA);
    expect(folderA).toMatchObject({ name: pdf.originalname, folder: 'Nhật Bản / Tháng 2' });
    expect(folderB.id).not.toBe(folderA.id);
    expect(storage.upload).toHaveBeenCalledTimes(1);
    expect(folderA).not.toHaveProperty('path');
  });

  it('serves only a valid signed share and returns a download filename', async () => {
    const { controller, pdf } = fixture();
    const item = await controller.upload(pdf, 'Tour');
    const { url } = await controller.share(item.id);
    const { searchParams } = new URL(url);
    const exp = searchParams.get('exp') ?? undefined;
    const sig = searchParams.get('sig') ?? undefined;
    const response = { set: jest.fn(), sendFile: jest.fn() };
    const res = response as unknown as Response;
    await expect(controller.shared(item.id, exp, 'x', res)).rejects.toThrow('Link đã hết hạn');
    expect(response.sendFile).not.toHaveBeenCalled();
    await controller.shared(item.id, exp, sig, res);
    expect(response.set).toHaveBeenCalledWith(expect.objectContaining({
      'Content-Disposition': expect.stringContaining(encodeURIComponent(pdf.originalname)),
      'Content-Type': 'application/pdf',
    }));
    expect(response.sendFile).toHaveBeenCalledWith(expect.stringMatching(/\.pdf$/), { root: '/data/files' });
  });
});
