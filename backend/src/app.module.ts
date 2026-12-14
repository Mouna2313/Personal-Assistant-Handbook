import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { ActivityModule } from './activity/activity.module';
import { BooksModule } from './books/books.module';
import { DaysModule } from './days/days.module';
import { FoodModule } from './food/food.module';
import { MeasurementsModule } from './measurements/measurements.module';
import { MedicinesModule } from './medicines/medicines.module';
import { PhotosModule } from './photos/photos.module';
import { ProfileModule } from './profile/profile.module';
import { RoutinesModule } from './routines/routines.module';
import { DocsModule } from './docs/docs.module';
import { FilesModule } from './files/files.module';
import { FinanceModule } from './finance/finance.module';
import { HealthController } from './health.controller';
import { MailModule } from './mail/mail.module';
import { PrismaModule } from './prisma.module';
import { SCREENS_DIR } from './screens';
import { WeightModule } from './weight/weight.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    // The screens are plain static files, served from the same origin as the API: the new app's built
    // files in the deployed image, or the original screens locally. "/food" is served from food.html.
    ServeStaticModule.forRoot({
      rootPath: SCREENS_DIR,
      exclude: ['/api/{*splat}'],
      serveStaticOptions: { extensions: ['html'] },
    }),
    PrismaModule,
    MailModule,
    AuthModule,
    DocsModule,
    FilesModule,
    FinanceModule,
    WeightModule,
    ActivityModule,
    BooksModule,
    DaysModule,
    FoodModule,
    MeasurementsModule,
    MedicinesModule,
    PhotosModule,
    ProfileModule,
    RoutinesModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
