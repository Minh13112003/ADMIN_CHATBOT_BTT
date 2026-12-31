import { CustomerExportController } from './conversations/customer-export.controller';
import { AppAppearanceController } from './app-mobile/app-appearance.controller';
import { AppContentController } from './app-mobile/app-content.controller';
import { MobilePreviewController, MobilePreviewService } from './app-mobile/mobile-preview.controller';
import { Module } from '@nestjs/common';
import { StickersController } from './stickers/stickers.controller';
import { LinkPreviewController } from './link-preview/link-preview.controller';
import { StickersService } from './stickers/stickers.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ActivityController } from './activity/activity.controller';
import { BroadcastsController } from './broadcasts/broadcasts.controller';
import { BroadcastsService } from './broadcasts/broadcasts.service';
import { ActivityInterceptor } from './activity/activity.interceptor';
import { ActivityService } from './activity/activity.service';
import { MessageActionsController, TrashController } from './conversations/message-actions.controller';
import { MessageActionsService } from './conversations/message-actions.service';
import { TrashService } from './conversations/trash.service';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { AssignmentService } from './conversations/assignment.service';
import { AppSettingsController } from './app-settings/app-settings.controller';
import { AppSettingsService } from './app-settings/app-settings.service';
import { ConversationsController, CustomersController, MessagesController } from './conversations/conversations.controller';
import { DealsController } from './conversations/deals.controller';
import { ConversationsService } from './conversations/conversations.service';
import { FlightTicketsController } from './conversations/flight-tickets.controller';
import { FlightTicketsService } from './conversations/flight-tickets.service';
import { TicketReaderService } from './conversations/ticket-reader.service';
import { AppFlightTicketsService } from './app-mobile/app-flight-tickets.service';
import { HealthController } from './health.controller';
import { IngestController, IngestKeyGuard } from './ingest/ingest.controller';
import { IngestService } from './ingest/ingest.service';
import { PrismaModule } from './prisma/prisma.service';
import { RealtimeGateway } from './realtime/realtime.gateway';
import { StorageModule } from './storage/storage.module';
import { StatsController } from './stats/stats.controller';
import { StatsService } from './stats/stats.service';
import { StatsBoardService } from './stats/stats-board.service';
import { AutoRepliesController, TemplatesController } from './templates/templates.controller';
import { UsersController } from './users/users.controller';
import { DepartmentsController } from './users/departments.controller';
import { TourInterestController } from './tour-interest/tour-interest.controller';
import { TourInterestService } from './tour-interest/tour-interest.service';
import { ConversationScopeGuard } from './conversations/scope.guard';
import { TourTagsController } from './tour-interest/tour-tags.controller';
import { ToursController } from './tours/tours.controller';
import { TourCatalogService } from './tours/tour-catalog.service';
import { PricingService } from './tours/pricing.service';
import { VouchersController } from './vouchers/vouchers.controller';
import { ChannelSettingsController } from './channels/channel-settings.controller';
import { ZaloOAuthController, ZaloWebhookController } from './channels/zalo.controller';
import { ZaloService } from './channels/zalo.service';
import { FacebookAdminController, FacebookWebhookController } from './channels/facebook.controller';
import { FacebookService } from './channels/facebook.service';
import { FacebookPageController } from './channels/facebook-page.controller';
import { FacebookPageService } from './channels/facebook-page.service';
import { FacebookImportController, FacebookSyncService } from './channels/facebook-sync.service';
import { ZaloImportController, ZaloSyncController, ZaloSyncService } from './channels/zalo-sync.service';
import { AppAccountService } from './app-mobile/app-account.service';
import { AppAuthGuard } from './app-mobile/app-auth.guard';
import { AppAuthController, AppUsersController, ConversationAppAccountController } from './app-mobile/app-mobile.controller';
import { AppBookingsController, AppCatalogController, ConversationAppBookingController } from './app-mobile/app-bookings.controller';
import { AppBookingsService } from './app-mobile/app-bookings.service';
import { ProfileController } from './auth/profile.controller';
import { AppFavoritesController, AppMiscController, AppNotificationsController } from './app-mobile/app-extras.controller';
import { AppExtrasService } from './app-mobile/app-extras.service';
import { AppNotificationsService } from './app-mobile/app-notifications.service';
import { NoiBoController } from './noi-bo/noi-bo.controller';
import { NoiBoService } from './noi-bo/noi-bo.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 600 }]),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.get<string>('JWT_SECRET');
        if (!secret || secret.length < 32) throw new Error('JWT_SECRET phải có ít nhất 32 ký tự');
        return { secret };
      },
    }),
    PrismaModule,
    StorageModule,
  ],
  controllers: [
    StickersController,
    NoiBoController,
    LinkPreviewController,
    HealthController,
    AuthController,
    UsersController,
    DepartmentsController,
    TourInterestController,
    TourTagsController,
    ToursController,
    VouchersController,
    ChannelSettingsController,
    AppSettingsController,
    AppAppearanceController,
    AppContentController,
    MobilePreviewController,
    ZaloOAuthController,
    ZaloWebhookController,
    ZaloSyncController,
    ZaloImportController,
    FacebookAdminController,
    FacebookImportController,
    FacebookPageController,
    FacebookWebhookController,
    AppAuthController,
    AppUsersController,
    ConversationAppAccountController,
    AppBookingsController,
    AppCatalogController,
    ConversationAppBookingController,
    AppNotificationsController,
    AppFavoritesController,
    AppMiscController,
    ProfileController,
    MessageActionsController,
    TrashController,
    ActivityController,
    BroadcastsController,
    ConversationsController,
    FlightTicketsController,
    CustomersController,
    CustomerExportController,
    DealsController,
    MessagesController,
    TemplatesController,
    AutoRepliesController,
    StatsController,
    IngestController,
  ],
  providers: [
    StickersService,
    NoiBoService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: ActivityInterceptor },
    ActivityService,
    BroadcastsService,
    MessageActionsService,
    TrashService,
    IngestKeyGuard,
    ZaloService,
    ZaloSyncService,
    FacebookService,
    FacebookSyncService,
    FacebookPageService,
    IngestService,
    TourInterestService,
    AppAccountService,
    AppBookingsService,
    AppFlightTicketsService,
    AppExtrasService,
    AppNotificationsService,
    AppAuthGuard,
    TourCatalogService,
    MobilePreviewService,
    PricingService,
    ConversationScopeGuard,
    ConversationsService,
    FlightTicketsService,
    TicketReaderService,
    AssignmentService,
    AppSettingsService,
    StatsService,
    StatsBoardService,
    RealtimeGateway,
  ],
})
export class AppModule {}
