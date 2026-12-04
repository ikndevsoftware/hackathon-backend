import {
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { SkipArcjet } from '../../common/decorators/skip-arcjet.decorator.js';
import { HealthService } from './health.service.js';

@Controller()
@AllowAnonymous()
@SkipArcjet()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('health')
  health(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<{ status: 'ok' }> {
    const databaseReady = await this.healthService.isDatabaseReady();

    if (!databaseReady) {
      throw new ServiceUnavailableException({
        status: 'error',
        checks: { database: 'down' },
      });
    }

    return { status: 'ok' };
  }
}
