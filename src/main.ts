import 'dotenv/config';
import type { LogLevel } from '@nestjs/common';
import { validateEnvironment } from './lib/config/env.validation.js';

validateEnvironment();

const isProduction = process.env.NODE_ENV === 'production';

const logLevels: LogLevel[] =
  !isProduction || process.env.LOG_LEVEL === 'debug'
    ? ['log', 'debug', 'warn', 'error', 'fatal']
    : ['log', 'warn', 'error', 'fatal'];

const LOCAL_CORS_ORIGINS = ['http://localhost:5173', 'http://localhost:3000'];

function corsOrigins(): string[] {
  const configured = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return configured.length > 0 ? configured : LOCAL_CORS_ORIGINS;
}

async function bootstrap() {
  const { ConsoleLogger, ValidationPipe } = await import('@nestjs/common');
  const { NestFactory, Reflector } = await import('@nestjs/core');
  const { TracerService } = await import('@nestjs/observe');
  const { default: helmet } = await import('helmet');
  const { AppModule } = await import('./app.module.js');
  const { AllExceptionsFilter } = await import(
    './common/filters/all-exceptions.filter.js'
  );
  const { ResponseInterceptor } = await import(
    './common/interceptors/response.interceptor.js'
  );
  const { createRequestLogMiddleware } = await import(
    './common/middleware/request-log.middleware.js'
  );
  const { validationExceptionFactory } = await import(
    './common/pipes/validation-exception.factory.js'
  );
  const { ObserveInstrument } = await import('./lib/observe/observe.module.js');

  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    instrument: ObserveInstrument,
    logger: new ConsoleLogger({
      json: true,
      logLevels,
      redact: ['password', 'authorization', 'cookie', 'token'],
    }),
  });

  app.use(helmet({ hsts: isProduction }));
  app.enableCors({ origin: corsOrigins(), credentials: true });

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
