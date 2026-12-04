import { createObserveModule } from '@nestjs/observe';

const created = createObserveModule();

export const ObserveInstrument = created.ObserveInstrument;

const isProduction = process.env.NODE_ENV === 'production';
const appKey = process.env.OBSERVE_APP_KEY;
const appSecret = process.env.OBSERVE_APP_SECRET;

if (isProduction && (!appKey || !appSecret)) {
  throw new Error(
    'OBSERVE_APP_KEY and OBSERVE_APP_SECRET are required when NODE_ENV=production. Set them, or run outside production to log to the console instead.',
  );
}

/**
 * NestJS Observe, imported once at the top of AppModule. Outside production it
 * is disabled and records or sends nothing, so the app runs with the Nest
 * `Logger` printing to the console. In production a missing key pair stops
 * startup instead of silently dropping telemetry.
 */
export const ObserveModule = created.ObserveModule.forRoot({
  enabled: isProduction,
  appKey: appKey ?? '',
  appSecret: appSecret ?? '',
  serviceId: process.env.OBSERVE_SERVICE_ID ?? 'hackathon-api',
  http: {
    ignore: ['/health', '/ready'],
    getUserId: (request: { user?: { id?: string } | null }) =>
      String(request.user?.id ?? 'anonymous'),
  },
});
