import { SetMetadata } from '@nestjs/common';

export const SKIP_ARCJET_KEY = 'skipArcjet';

/**
 * Marks a route (or controller) as exempt from the global Arcjet guard. Use it
 * only for routes a monitor must reach without being rate limited or blocked,
 * such as the health checks.
 */
export const SkipArcjet = () => SetMetadata(SKIP_ARCJET_KEY, true);
