import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { join, resolve } from 'path';
import { AuthModule } from './auth/auth.module';
import { DocsModule } from './docs/docs.module';
import { FilesModule } from './files/files.module';
import { HealthController } from './health.controller';
import { MailModule } from './mail/mail.module';
import { PrismaModule } from './prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    // The app's screens are plain static files, served from the same origin as the API.
    ServeStaticModule.forRoot({
      rootPath: resolve(process.env.FRONTEND_DIR || join(process.cwd(), '..', 'frontend')),
      exclude: ['/api/{*splat}'],
    }),
    PrismaModule,
    MailModule,
    AuthModule,
    DocsModule,
    FilesModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
