import { Inject, Injectable, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ARCJET, ArcjetGuard, type ArcjetNest } from '@arcjet/nest';
import { SKIP_ARCJET_KEY } from '../decorators/skip-arcjet.decorator.js';

/**
 * The project's global Arcjet guard. It behaves exactly like the SDK guard for
 * every route, except that a route or controller marked with `@SkipArcjet()`
 * is allowed through untouched. The health checks use this so a busy monitor
 * is never mistaken for an attacker.
 */
@Injectable()
export class SkipAwareArcjetGuard extends ArcjetGuard {
  constructor(
    @Inject(ARCJET) aj: ArcjetNest,
    private readonly reflector: Reflector,
  ) {
    super(aj);
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_ARCJET_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (skip) {
      return true;
    }

    return super.canActivate(context);
  }
}
