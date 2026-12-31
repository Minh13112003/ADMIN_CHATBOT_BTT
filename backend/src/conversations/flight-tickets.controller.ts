import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser } from '../auth/auth.decorators';
import { GIOI_HAN_TEP_TOI_DA } from '../common/attachments';
import { FlightTicketsService } from './flight-tickets.service';
import { ConversationScopeGuard } from './scope.guard';
import { TicketReaderService } from './ticket-reader.service';

class PassengerDto {
  @IsString() @MaxLength(100) name: string;
  @IsOptional() @IsString() @MaxLength(30) ticketNo?: string;
}

class FlightDto {
  @IsString() @MaxLength(12) flightNo: string;
  @IsString() @MaxLength(80) from: string;
  @IsString() @MaxLength(80) to: string;
  @IsString() @MaxLength(10) departDate: string;
  @IsString() @MaxLength(5) departTime: string;
  @IsOptional() @IsString() @MaxLength(10) arriveDate?: string;
  @IsOptional() @IsString() @MaxLength(5) arriveTime?: string;
}

/** Nội dung kiểm tra ở `common/ve-may-bay.ts`, ở đây chỉ chặn kiểu dữ liệu và độ dài. */
class TicketDto {
  @IsString() @MaxLength(60) airline: string;
  @IsString() @MaxLength(20) pnr: string;
  @IsArray() @ArrayMaxSize(50, { message: 'Mỗi vé tối đa 50 hành khách' }) @ValidateNested({ each: true }) @Type(() => PassengerDto) passengers: PassengerDto[];
  @IsArray() @ArrayMaxSize(8, { message: 'Mỗi vé tối đa 8 chuyến bay' }) @ValidateNested({ each: true }) @Type(() => FlightDto) flights: FlightDto[];
  @IsOptional() @IsString() @MaxLength(200) baggage?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

class ReadTicketDto {
  @IsOptional() @IsString() @MaxLength(2000) link?: string;
}

/** Đi được cả dạng JSON lẫn multipart (kèm file). */
class SendTicketDto {
  @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() confirm?: boolean;
  /** Đơn tour chứa vé này trong app. Bắt buộc khi khách có đơn. */
  @IsOptional() @IsUUID() dealId?: string;
}

@Controller('conversations/:id/flight-tickets')
@UseGuards(ConversationScopeGuard)
export class FlightTicketsController {
  constructor(private svc: FlightTicketsService, private reader: TicketReaderService) {}

  @Get()
  list(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.list(id);
  }

  /** Đọc vé từ ảnh, PDF, Word, Excel hoặc link. Chỉ trả kết quả cho sale xem, chưa lưu, chưa gửi khách. */
  @Post('read')
  @HttpCode(200)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: GIOI_HAN_TEP_TOI_DA, files: 1 } }))
  read(@Body() dto: ReadTicketDto, @UploadedFile() file?: Express.Multer.File) {
    return this.reader.doc({ file, link: dto.link });
  }

  @Post()
  create(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TicketDto) {
    return this.svc.create(me, id, dto);
  }

  @Patch(':ticketId')
  update(@Param('id', ParseUUIDPipe) id: string, @Param('ticketId', ParseUUIDPipe) ticketId: string, @Body() dto: TicketDto) {
    return this.svc.update(id, ticketId, dto);
  }

  @Delete(':ticketId')
  remove(@Param('id', ParseUUIDPipe) id: string, @Param('ticketId', ParseUUIDPipe) ticketId: string) {
    return this.svc.remove(id, ticketId);
  }

  @Post(':ticketId/send')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: GIOI_HAN_TEP_TOI_DA, files: 1 } }))
  send(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('ticketId', ParseUUIDPipe) ticketId: string, @Body() dto: SendTicketDto, @UploadedFile() file?: Express.Multer.File) {
    return this.svc.send(me, id, ticketId, dto, file);
  }
}
