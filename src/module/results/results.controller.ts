import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import {
  AuthGuard,
  Roles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { ResultsService } from './results.service.js';

@Controller('hackathon/:hackathonId')
@UseGuards(AuthGuard)
export class ResultsController {
  constructor(private readonly resultsService: ResultsService) {}

  @Post('publish-results')
  @Roles(['ADMIN'])
  @ResponseMessage('Results published successfully')
  publishResults(
    @Param('hackathonId') hackathonId: string,
    @Session() session: UserSession,
  ) {
    return this.resultsService.publishResults(hackathonId, session.user.id);
  }

  @Get('standings')
  @Roles(['ADMIN'])
  getStandings(
    @Param('hackathonId') hackathonId: string,
    @Session() session: UserSession,
  ) {
    return this.resultsService.getStandings(hackathonId, session.user.id);
  }

  @Get('results')
  getParticipantResults(
    @Param('hackathonId') hackathonId: string,
    @Session() session: UserSession,
  ) {
    return this.resultsService.getParticipantResults(
      hackathonId,
      session.user.id,
    );
  }
}
