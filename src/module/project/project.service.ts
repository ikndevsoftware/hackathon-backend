import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { redact } from '../../common/logging/log-fields.js';
import { PrismaService } from '../../lib/database/prisma.service.js';
import { MailService } from '../../lib/mail/mail.service.js';
import { CreateProjectDto } from './dto/create-project.dto.js';
import { UpdateProjectDto } from './dto/update-project.dto.js';

const projectInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} as const;

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async create(hackathonId: string, dto: CreateProjectDto, userId: string) {
    const hackathon = await this.requireHackathon(hackathonId);

    if (!hackathon.isActive) {
      throw new BadRequestException('This hackathon is not active');
    }

    if (hackathon.endDate.getTime() <= Date.now()) {
      throw new BadRequestException('This hackathon has already ended');
    }

    const participant = await this.prisma.hackathonParticipant.findUnique({
      where: {
        hackathonId_userId: {
          hackathonId,
          userId,
        },
      },
    });

    if (!participant) {
      throw new ForbiddenException(
        'You must join this hackathon before submitting a project',
      );
    }

    try {
      const project = await this.prisma.project.create({
        data: {
          hackathonId,
          userId,
          title: dto.title,
          description: dto.description,
          repoUrl: dto.repoUrl,
          demoUrl: dto.demoUrl,
        },
        include: projectInclude,
      });

      this.logger.log(
        redact({
          event: 'project.submitted',
          projectId: project.id,
          hackathonId,
          userId,
        }),
      );

      return project;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'You have already submitted a project for this hackathon',
        );
      }

      throw error;
    }
  }

  async findAllForHackathon(hackathonId: string) {
    await this.requireHackathon(hackathonId);

    return this.prisma.project.findMany({
      where: { hackathonId },
      orderBy: { createdAt: 'desc' },
      include: projectInclude,
    });
  }

  async findOne(
    hackathonId: string,
    projectId: string,
    userId: string,
    role?: string | string[],
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: projectInclude,
    });

    if (!project || project.hackathonId !== hackathonId) {
      throw new NotFoundException(`Project with id ${projectId} was not found`);
    }

    if (!this.isAdmin(role) && project.userId !== userId) {
      throw new ForbiddenException('You can only view your own project');
    }

    return project;
  }

  async update(
    hackathonId: string,
    projectId: string,
    dto: UpdateProjectDto,
    userId: string,
  ) {
    await this.requireEditableProject(hackathonId, projectId, userId);

    return this.prisma.project.update({
      where: { id: projectId },
      data: {
        title: dto.title,
        description: dto.description,
        repoUrl: dto.repoUrl,
        demoUrl: dto.demoUrl,
      },
      include: projectInclude,
    });
  }

  async publish(hackathonId: string, projectId: string, userId: string) {
    const existing = await this.requireEditableProject(
      hackathonId,
      projectId,
      userId,
    );

    const isFirstPublish = existing.publishedAt === null;

    const project = await this.prisma.project.update({
      where: { id: projectId },
      data: {
        status: 'PUBLISHED',
        ...(isFirstPublish ? { publishedAt: new Date() } : {}),
      },
      include: projectInclude,
    });

    this.logger.log(
      redact({
        event: 'project.published',
        projectId,
        hackathonId,
        userId,
      }),
    );

    if (isFirstPublish) {
      void this.dispatchPublishMail(project, existing.hackathon.name);
    }

    return project;
  }

  private async dispatchPublishMail(
    project: {
      title: string;
      user: { id: string; name: string; email: string };
    },
    hackathonName: string,
  ) {
    try {
      this.mail.sendSubmissionConfirmation({
        to: project.user.email,
        userId: project.user.id,
        name: project.user.name,
        projectTitle: project.title,
        hackathonName,
      });

      const admins = await this.prisma.user.findMany({
        where: { role: 'ADMIN' },
        select: { id: true, email: true },
      });

      this.mail.notifyAdminsNewSubmission({
        admins,
        projectTitle: project.title,
        hackathonName,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.error(
        redact({
          event: 'mail.failed',
          mailType: 'submission-confirmation',
          userId: project.user.id,
          error: message,
        }),
      );
    }
  }

  async unpublish(hackathonId: string, projectId: string, userId: string) {
    const project = await this.requireOwnedProject(
      hackathonId,
      projectId,
      userId,
    );

    await this.assertNoScores(project.id, 'unpublish');
    this.assertBeforeEndDate(project.hackathon.endDate);

    return this.prisma.project.update({
      where: { id: projectId },
      data: { status: 'DRAFT' },
      include: projectInclude,
    });
  }

  async remove(hackathonId: string, projectId: string, userId: string) {
    const project = await this.requireOwnedProject(
      hackathonId,
      projectId,
      userId,
    );

    await this.assertNoScores(project.id, 'delete');
    this.assertBeforeEndDate(project.hackathon.endDate);

    return this.prisma.project.delete({
      where: { id: projectId },
      include: projectInclude,
    });
  }

  private async requireHackathon(hackathonId: string) {
    const hackathon = await this.prisma.hackathon.findUnique({
      where: { id: hackathonId },
    });

    if (!hackathon) {
      throw new NotFoundException(
        `Hackathon with id ${hackathonId} was not found`,
      );
    }

    return hackathon;
  }

  private async requireEditableProject(
    hackathonId: string,
    projectId: string,
    userId: string,
  ) {
    const project = await this.requireOwnedProject(
      hackathonId,
      projectId,
      userId,
    );

    this.assertBeforeEndDate(project.hackathon.endDate);

    return project;
  }

  private async requireOwnedProject(
    hackathonId: string,
    projectId: string,
    userId: string,
  ) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      include: { hackathon: true },
    });

    if (!project || project.hackathonId !== hackathonId) {
      throw new NotFoundException(`Project with id ${projectId} was not found`);
    }

    if (project.userId !== userId) {
      throw new ForbiddenException('You can only change your own project');
    }

    return project;
  }

  private assertBeforeEndDate(endDate: Date) {
    if (endDate.getTime() <= Date.now()) {
      throw new BadRequestException('This hackathon has already ended');
    }
  }

  private async assertNoScores(
    projectId: string,
    action: 'unpublish' | 'delete',
  ) {
    const scoreCount = await this.prisma.score.count({
      where: { projectId },
    });

    if (scoreCount > 0) {
      throw new ConflictException(
        action === 'delete'
          ? 'Cannot delete a project that already has scores'
          : 'Cannot unpublish a project that already has scores',
      );
    }
  }

  private isAdmin(role?: string | string[]) {
    return Array.isArray(role) ? role.includes('ADMIN') : role === 'ADMIN';
  }
}
