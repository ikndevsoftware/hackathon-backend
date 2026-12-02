import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import {
  AuthGuard,
  Roles,
  Session,
  type UserSession,
} from '@thallesp/nestjs-better-auth';
import { ResponseMessage } from '../../common/decorators/response-message.decorator.js';
import { UpdateRoleDto } from './dto/update-role.dto.js';
import { UserService } from './user.service.js';

@Controller('user')
@UseGuards(AuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('all')
  @Roles(['ADMIN'])
  findAll() {
    return this.userService.findAll();
  }

  @Get('me')
  findMe(@Session() session: UserSession) {
    return this.userService.findMe(session.user.id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userService.findOne(id);
  }

  @Patch(':id/role')
  @Roles(['ADMIN'])
  @ResponseMessage('Role updated successfully')
  updateRole(
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
    @Session() session: UserSession,
  ) {
    return this.userService.updateRole(session.user.id, id, dto.role);
  }
}
