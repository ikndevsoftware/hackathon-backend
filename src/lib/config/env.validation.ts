import { plainToInstance } from 'class-transformer';
import { IsNotEmpty, validateSync } from 'class-validator';

/**
 * Every name the app must have to serve a real production event. The list is
 * the contract for the startup error: missing names are reported, never values.
 */
export const REQUIRED_PRODUCTION_VARIABLES = [
  'DATABASE_URL',
  'BETTER_AUTH_SECRET',
  'BETTER_AUTH_URL',
  'ARCJET_KEY',
  'ARCJET_MODE',
  'RESEND_API_KEY',
  'MAIL_FROM',
  'OBSERVE_APP_KEY',
  'OBSERVE_APP_SECRET',
  'CORS_ORIGINS',
] as const;

class ProductionEnvironment {
  @IsNotEmpty()
  DATABASE_URL!: string;

  @IsNotEmpty()
  BETTER_AUTH_SECRET!: string;

  @IsNotEmpty()
  BETTER_AUTH_URL!: string;

  @IsNotEmpty()
  ARCJET_KEY!: string;

  @IsNotEmpty()
  ARCJET_MODE!: string;

  @IsNotEmpty()
  RESEND_API_KEY!: string;

  @IsNotEmpty()
  MAIL_FROM!: string;

  @IsNotEmpty()
  OBSERVE_APP_KEY!: string;

  @IsNotEmpty()
  OBSERVE_APP_SECRET!: string;

  @IsNotEmpty()
  CORS_ORIGINS!: string;
}

/**
 * Validate the environment once, before any other module reads `process.env`.
 * In production it refuses to start with missing values or an Arcjet mode
 * other than `LIVE`. Outside production it does nothing, so local work is
 * unchanged. Errors list names only, never values.
 */
export function validateEnvironment(
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (env.NODE_ENV !== 'production') {
    return;
  }

  const parsed = plainToInstance(ProductionEnvironment, env);
  const errors = validateSync(parsed);
  const missing = errors.map((error) => error.property);

  if (missing.length > 0) {
    throw new Error(
      `Missing required production environment variables: ${missing.join(
        ', ',
      )}. Set them before starting the app.`,
    );
  }

  if (env.ARCJET_MODE !== 'LIVE') {
    throw new Error(
      'ARCJET_MODE must be LIVE in production. Review the Arcjet dry run decisions first, then set ARCJET_MODE=LIVE.',
    );
  }
}
