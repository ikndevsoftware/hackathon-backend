import 'dotenv/config';
import {
  ConsoleLogger,
  ValidationPipe,
  type LogLevel,
} from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { TracerService } from '@nestjs/observe';
import { AppModule } from './app.module.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { ResponseInterceptor } from './common/interceptors/response.interceptor.js';
import { createRequestLogMiddleware } from './common/middleware/request-log.middleware.js';
import { validationExceptionFactory } from './common/pipes/validation-exception.factory.js';
import { ObserveInstrument } from './lib/observe/observe.module.js';

const isProduction = process.env.NODE_ENV === 'production';

const logLevels: LogLevel[] =
  !isProduction || process.env.LOG_LEVEL === 'debug'
    ? ['log', 'debug', 'warn', 'error', 'fatal']
    : ['log', 'warn', 'error', 'fatal'];

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    instrument: ObserveInstrument,
    logger: new ConsoleLogger({
      json: true,
      logLevels,
      redact: ['password', 'authorization', 'cookie', 'token'],
    }),
  });

  app.use(createRequestLogMiddleware(app.get(TracerService)));
  app.useGlobalFilters(new AllExceptionsFilter(app.get(TracerService)));
  app.useGlobalInterceptors(new ResponseInterceptor(app.get(Reflector)));
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );

  app.enableShutdownHooks();

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
