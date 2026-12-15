import { Global, Module } from '@nestjs/common';
import { AnhBaiVietController } from './anh-bai-viet.controller';
import { AttachmentsService } from './attachments.service';
import { FilesController } from './files.controller';
import { StorageService } from './storage.service';
import { TourLibraryController } from './tour-library.controller';

@Global()
@Module({
  controllers: [FilesController, AnhBaiVietController, TourLibraryController],
  providers: [StorageService, AttachmentsService],
  exports: [StorageService, AttachmentsService],
})
export class StorageModule {}
