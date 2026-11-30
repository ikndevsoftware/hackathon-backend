import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { computeProjectScore } from '../../common/scoring/scoring.js';
import { PrismaService } from '../../lib/database/prisma.service.js';
import { rankProjects } from './ranking.js';

interface RowBase {
  projectId: string;
  userId: string;
  title: string;
  ownerName: string;
  total: number | null;
  incomplete: boolean;
}

const WINNER_RANK_LIMIT = 3;

@Injectable()
export class ResultsService {
  constructor(private readonly prisma: PrismaService) {}

  async publishResults(hackathonId: string, userId: string) {
    const hackathon = await this.requireHackathon(hackathonId);
    this.requireAuthor(hackathon, userId);

    if (hackathon.resultsPublishedAt) {
      return hackathon;
    }

    if (!hackathon.scoringLockedAt) {
      throw new ConflictException(
        'Scoring must be locked before results can be published',
      );
    }

    await this.prisma.hackathon.updateMany({
      where: {
        id: hackathonId,
        resultsPublishedAt: null,
      },
      data: {
        resultsPublishedAt: new Date(),
      },
    });

    return this.requireHackathon(hackathonId);
  }

  async getStandings(hackathonId: string, userId: string) {
    const hackathon = await this.requireHackathon(hackathonId);
    this.requireAuthor(hackathon, userId);

    const rows = await this.loadRankedRows(hackathonId);

    return rows.map((row) => ({
      rank: row.rank,
      projectId: row.projectId,
      title: row.title,
      ownerName: row.ownerName,
      total: row.total,
      incomplete: row.incomplete,
    }));
  }

  async getParticipantResults(hackathonId: string, userId: string) {
    const hackathon = await this.requireHackathon(hackathonId);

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
        'You are not a participant of this hackathon',
      );
    }

    if (!hackathon.resultsPublishedAt) {
      throw new ConflictException('Results have not been published yet');
    }

    const rows = await this.loadRankedRows(hackathonId);
    const ownRow = rows.find((row) => row.userId === userId) ?? null;

    const winners = rows
      .filter((row) => row.rank !== null && row.rank <= WINNER_RANK_LIMIT)
      .map((row) => ({
        rank: row.rank,
        projectId: row.projectId,
        title: row.title,
        ownerName: row.ownerName,
        total: row.total,
      }));

    return {
      own: ownRow
        ? {
            rank: ownRow.rank,
            projectId: ownRow.projectId,
            title: ownRow.title,
            total: ownRow.total,
            incomplete: ownRow.incomplete,
          }
        : null,
      winners,
    };
  }

  private async loadRankedRows(hackathonId: string) {
    const [criteria, judges, projects] = await this.prisma.$transaction([
      this.prisma.criterion.findMany({
        where: { hackathonId },
        select: { id: true, weight: true },
      }),
      this.prisma.hackathonJudge.findMany({
        where: { hackathonId },
        select: { userId: true },
      }),
      this.prisma.project.findMany({
        where: {
          hackathonId,
          status: 'PUBLISHED',
        },
        select: {
          id: true,
          userId: true,
          title: true,
          user: {
            select: {
              name: true,
            },
          },
          scores: {
            select: {
              judgeId: true,
              criterionId: true,
              value: true,
            },
          },
        },
      }),
    ]);

    const judgeIds = judges.map((judge) => judge.userId);

    const rows: RowBase[] = projects.map((project) => {
      const { total, incomplete } = computeProjectScore(
        criteria,
        judgeIds,
        project.scores,
      );

      return {
        projectId: project.id,
        userId: project.userId,
        title: project.title,
        ownerName: project.user.name,
        total,
        incomplete,
      };
    });

    return rankProjects(rows);
  }

  private requireAuthor(hackathon: { authorId: string }, userId: string) {
    if (hackathon.authorId !== userId) {
      throw new ForbiddenException(
        'Only the hackathon author can perform this action',
      );
    }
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
}
