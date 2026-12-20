import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../lib/database/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { Role } from '../../generated/prisma/enums.js';
import { redact } from '../../common/logging/log-fields.js';

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
} as const;

const MAX_TRANSACTION_ATTEMPTS = 5;
const TRANSACTION_MAX_WAIT_MS = 5000;
const TRANSACTION_TIMEOUT_MS = 10000;

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException(`User with id ${id} was not found`);
    }

    return user;
  }

  async findMe(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: publicUserSelect,
    });

    if (!user) {
      throw new NotFoundException(`User with id ${id} was not found`);
    }

    return user;
  }

  async updateRole(actorId: string, targetId: string, role: Role) {
    if (actorId === targetId) {
      throw new ForbiddenException('You cannot change your own role');
    }

    const updated = await this.withSerializableTransaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetId },
        select: { id: true, role: true },
      });

      if (!target) {
        throw new NotFoundException(`User with id ${targetId} was not found`);
      }

      if (target.role === role) {
        throw new ConflictException('User already has that role');
      }

      if (target.role === Role.ADMIN && role === Role.PARTICIPANT) {
        const adminCount = await tx.user.count({
          where: { role: Role.ADMIN },
        });

        if (adminCount <= 1) {
          throw new ConflictException('Cannot demote the last remaining admin');
        }
      }

      const user = await tx.user.update({
        where: { id: targetId },
        data: { role },
        select: publicUserSelect,
      });

      if (target.role === Role.ADMIN && role === Role.PARTICIPANT) {
        await tx.session.deleteMany({ where: { userId: targetId } });
      }

      return user;
    });

    this.logger.log(
      redact({
        event: 'user.role_changed',
        actorId,
        targetUserId: targetId,
        role,
      }),
    );

    return updated;
  }

  private async withSerializableTransaction<T>(
    run: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.prisma.$transaction(run, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          maxWait: TRANSACTION_MAX_WAIT_MS,
          timeout: TRANSACTION_TIMEOUT_MS,
        });
      } catch (error) {
        if (
          attempt < MAX_TRANSACTION_ATTEMPTS &&
          this.isSerializationConflict(error)
        ) {
          continue;
        }

        throw error;
      }
    }
  }

  private isSerializationConflict(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2034'
    );
  }
}
