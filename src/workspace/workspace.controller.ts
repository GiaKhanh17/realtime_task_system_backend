import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    Request,
    UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { WorkspaceAccessGuard } from '../common/guards/workspace-access.guard';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { WorkspaceService } from './workspace.service';

@Controller('workspaces')
@UseGuards(JwtAuthGuard)
export class WorkspaceController {
  constructor(private workspaceService: WorkspaceService) {}

  @Post()
  async create(@Body() createDto: CreateWorkspaceDto, @Request() req) {
    return this.workspaceService.create(createDto, req.user.id);
  }

  @Get()
  async findAll(@Request() req) {
    return this.workspaceService.findAllByUser(req.user.id);
  }

  @Get('invitations/me')
  async listMyInvitations(@Request() req) {
    return this.workspaceService.listMyInvitations(req.user.id);
  }

  @Get('invitations/rejected')
  async listRejectedInvitations(@Request() req) {
    return this.workspaceService.listRejectedInvitationsSent(req.user.id);
  }

  @Post('invitations/:id/accept')
  async acceptInvitation(@Param('id') id: string, @Request() req) {
    return this.workspaceService.acceptInvitation(id, req.user.id);
  }

  @Post('invitations/:id/reject')
  async rejectInvitation(@Param('id') id: string, @Request() req) {
    return this.workspaceService.rejectInvitation(id, req.user.id);
  }

  @Get(':id')
  @UseGuards(WorkspaceAccessGuard)
  async findOne(@Param('id') id: string, @Request() req) {
    return this.workspaceService.findOne(id, req.user.id);
  }

  @Get(':id/members')
  @UseGuards(WorkspaceAccessGuard)
  async getMembers(@Param('id') id: string, @Request() req) {
    return this.workspaceService.getMembers(id, req.user.id);
  }

  @Post(':id/members')
  @UseGuards(WorkspaceAccessGuard)
  async inviteMember(
    @Param('id') id: string,
    @Body() inviteDto: InviteMemberDto,
    @Request() req,
  ) {
    return this.workspaceService.inviteMember(id, inviteDto, req.user.id);
  }

  @Delete(':id/members/:userId')
  @UseGuards(WorkspaceAccessGuard)
  async removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Request() req,
  ) {
    return this.workspaceService.removeMember(id, userId, req.user.id);
  }

  @Delete(':id')
  @UseGuards(WorkspaceAccessGuard)
  async delete(@Param('id') id: string, @Request() req) {
    return this.workspaceService.delete(id, req.user.id);
  }
}