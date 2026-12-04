import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { redact } from '../../common/logging/log-fields.js';
import { PrismaService } from '../../lib/database/prisma.service.js';
import { MailService } from '../../lib/mail/mail.service.js';
import { CreateHackathonDto } from './dto/create-hackathon.dto.js';
import { UpdateHackathonDto } from './dto/update-hackathon.dto.js';

const hackathonInclude = {
  author: {
    select: {
      id: true,
      name: true,
    },
  },
  _count: {
    select: {
      participants: true,
    },
  },
} as const;

const DEFAULT_MIN_PARTICIPANTS = 40;
const DEFAULT_MAX_PARTICIPANTS = 100;

const MAX_TRANSACTION_ATTEMPTS = 5;
const TRANSACTION_MAX_WAIT_MS = 5000;
const TRANSACTION_TIMEOUT_MS = 10000;

@Injectable()
export class HackathonService {
  private readonly logger = new Logger(HackathonService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  create(dto: CreateHackathonDto, authorId: string) {
    const minParticipants = dto.minParticipants ?? DEFAULT_MIN_PARTICIPANTS;
    const maxParticipants = dto.maxParticipants ?? DEFAULT_MAX_PARTICIPANTS;

    this.validateBounds(minParticipants, maxParticipants);

    return this.prisma.hackathon.create({
      data: {
        name: dto.name,
        description: dto.description,
        startDate: dto.startsAt,
        endDate: dto.endsAt,
        isActive: dto.isActive ?? false,
        minParticipants,
        maxParticipants,
        authorId,
      },
      include: hackathonInclude,
    });
  }

  findAll() {
    return this.prisma.hackathon.findMany({
      orderBy: { createdAt: 'desc' },
      include: hackathonInclude,
    });
  }

  async join(hackathonId: string, userId: string) {
    try {
      const outcome = await this.withSerializableTransaction(async (tx) => {
        const hackathon = await tx.hackathon.findUnique({
          where: { id: hackathonId },
        });

        if (!hackathon) {
          throw new NotFoundException(
            `Hackathon with id ${hackathonId} was not found`,
          );
        }

        if (!hackathon.isActive) {
          throw new BadRequestException('This hackathon is not active');
        }

        if (hackathon.endDate.getTime() <= Date.now()) {
          throw new BadRequestException('This hackathon has already ended');
        }

        const judge = await tx.hackathonJudge.findUnique({
          where: {
            hackathonId_userId: {
              hackathonId,
              userId,
            },
          },
        });

        if (judge) {
          throw new BadRequestException(
            'A judge cannot join the same hackathon as a participant',
          );
        }

        const existing = await tx.hackathonParticipant.findUnique({
          where: {
            hackathonId_userId: {
              hackathonId,
              userId,
            },
          },
        });

        if (existing) {
          throw new ConflictException('You have already joined this hackathon');
        }

        const participantCount = await tx.hackathonParticipant.count({
          where: { hackathonId },
        });

        if (participantCount >= hackathon.maxParticipants) {
          throw new ConflictException('This hackathon is full');
        }

        const participant = await tx.hackathonParticipant.create({
          data: {
            hackathonId,
            userId,
          },
        });

        return {
          participant,
          hackathonName: hackathon.name,
          becameFull: participantCount + 1 === hackathon.maxParticipants,
        };
      });

      this.logger.log(
        redact({ event: 'hackathon.joined', hackathonId, userId }),
      );

      void this.dispatchJoinMail(outcome, userId);

      return outcome.participant;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('You have already joined this hackathon');
      }

      throw error;
    }
  }

  private async dispatchJoinMail(
    outcome: {
      participant: { id: string };
      hackathonName: string;
      becameFull: boolean;
    },
    userId: string,
  ) {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true },
      });

      if (user) {
        this.mail.sendJoinConfirmation({
          to: user.email,
          userId: user.id,
          name: user.name,
          hackathonName: outcome.hackathonName,
        });
      }

      if (outcome.becameFull) {
        const admins = await this.prisma.user.findMany({
          where: { role: 'ADMIN' },
          select: { id: true, email: true },
        });

        this.mail.notifyAdminsEventFull({
          admins,
          hackathonName: outcome.hackathonName,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.error(
        redact({
          event: 'mail.failed',
          mailType: 'join-confirmation',
          userId,
          error: message,
        }),
      );
    }
  }

  async leave(hackathonId: string, userId: string) {
    return this.withSerializableTransaction(async (tx) => {
      const hackathon = await tx.hackathon.findUnique({
        where: { id: hackathonId },
      });

      if (!hackathon) {
        throw new NotFoundException(
          `Hackathon with id ${hackathonId} was not found`,
        );
      }

      const membership = await tx.hackathonParticipant.findUnique({
        where: {
          hackathonId_userId: {
            hackathonId,
            userId,
          },
        },
      });

      if (!membership) {
        throw new NotFoundException('You have not joined this hackathon');
      }

      if (hackathon.startDate.getTime() <= Date.now()) {
        throw new ConflictException(
          'You cannot leave a hackathon that has already started',
        );
      }

      const project = await tx.project.findUnique({
        where: {
          hackathonId_userId: {
            hackathonId,
            userId,
          },
        },
      });

      if (project) {
        throw new ConflictException(
          'You cannot leave a hackathon after submitting a project',
        );
      }

      await tx.hackathonParticipant.delete({
        where: {
          hackathonId_userId: {
            hackathonId,
            userId,
          },
        },
      });

      return { hackathonId, userId };
    });
  }

  async findParticipants(hackathonId: string) {
    await this.findOne(hackathonId);

    const participants = await this.prisma.hackathonParticipant.findMany({
      where: { hackathonId },
      orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    return participants.map((participant) => ({
      id: participant.user.id,
      name: participant.user.name,
      email: participant.user.email,
      joinedAt: participant.joinedAt,
    }));
  }

  async findOne(id: string) {
    const hackathon = await this.prisma.hackathon.findUnique({
      where: { id },
      include: hackathonInclude,
    });

    if (!hackathon) {
      throw new NotFoundException(`Hackathon with id ${id} was not found`);
    }

    return hackathon;
  }

  async update(id: string, dto: UpdateHackathonDto) {
    const current = await this.findOne(id);

    const minParticipants = dto.minParticipants ?? current.minParticipants;
    const maxParticipants = dto.maxParticipants ?? current.maxParticipants;

    this.validateBounds(minParticipants, maxParticipants);

    return this.prisma.hackathon.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        startDate: dto.startsAt,
        endDate: dto.endsAt,
        isActive: dto.isActive,
        minParticipants,
        maxParticipants,
      },
      include: hackathonInclude,
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const criteriaCount = await tx.criterion.count({
          where: { hackathonId: id },
        });
        const judgeCount = await tx.hackathonJudge.count({
          where: { hackathonId: id },
        });
        const scoreCount = await tx.score.count({
          where: { project: { hackathonId: id } },
        });

        if (criteriaCount > 0 || judgeCount > 0 || scoreCount > 0) {
          throw new ConflictException(
            'Cannot delete a hackathon that still has criteria, judges, or scores',
          );
        }

        const projectCount = await tx.project.count({
          where: { hackathonId: id },
        });

        if (projectCount > 0) {
          throw new ConflictException(
            'Cannot delete a hackathon that still has projects',
          );
        }

        return tx.hackathon.delete({
          where: { id },
          include: hackathonInclude,
        });
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Cannot delete a hackathon that still has projects',
        );
      }

      throw error;
    }
  }

  private validateBounds(minParticipants: number, maxParticipants: number) {
    if (minParticipants < 1) {
      throw new BadRequestException('minParticipants must be at least 1');
    }

    if (maxParticipants < 1) {
      throw new BadRequestException('maxParticipants must be at least 1');
    }

    if (minParticipants > maxParticipants) {
      throw new BadRequestException(
        'minParticipants must not be greater than maxParticipants',
      );
    }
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
