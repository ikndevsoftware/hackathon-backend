import { config } from 'dotenv';

config();

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ArcjetModule } from '@arcjet/nest';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { SkipAwareArcjetGuard } from './common/guards/skip-aware-arcjet.guard.js';
import { auth } from './lib/auth/auth.js';
import {
  buildArcjetRules,
  type ArcjetMode,
} from './lib/arcjet/arcjet.rules.js';
import { PrismaModule } from './lib/database/prisma.module.js';
import { MailModule } from './lib/mail/mail.module.js';
import { ObserveModule } from './lib/observe/observe.module.js';
import { HackathonModule } from './module/hackathon/hackathon.module.js';
import { HealthModule } from './module/health/health.module.js';
import { JudgingModule } from './module/judging/judging.module.js';
import { ProjectModule } from './module/project/project.module.js';
import { ResultsModule } from './module/results/results.module.js';
import { UserModule } from './module/user/user.module.js';

const arcjetMode: ArcjetMode =
  process.env.ARCJET_MODE === 'LIVE' ? 'LIVE' : 'DRY_RUN';

@Module({
  imports: [
    ObserveModule,
    ArcjetModule.forRoot({
      isGlobal: true,
      key: process.env.ARCJET_KEY!,
      rules: buildArcjetRules(arcjetMode),
    }),
    AuthModule.forRoot({ auth }),
    PrismaModule,
    MailModule,
    UserModule,
    HackathonModule,
    ProjectModule,
    JudgingModule,
    ResultsModule,
    HealthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: SkipAwareArcjetGuard,
    },
  ],
})
export class AppModule {}
