import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SocketRegistry } from '../common/socket-registry';
import { UsersService } from '../common/users/users.service';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { WorkspaceInvitation } from './entities/workspace-invitation.entity';
import { WorkspaceMember } from './entities/workspace-member.entity';
import { Workspace } from './entities/workspace.entity';

@Injectable()
export class WorkspaceService {
  constructor(
    @InjectRepository(Workspace)
    private workspaceRepository: Repository<Workspace>,
    @InjectRepository(WorkspaceMember)
    private memberRepository: Repository<WorkspaceMember>,
    @InjectRepository(WorkspaceInvitation)
    private invitationRepository: Repository<WorkspaceInvitation>,
    private usersService: UsersService,
    private socketRegistry: SocketRegistry,
  ) {}

  async create(data: CreateWorkspaceDto, ownerId: string) {
    const workspace = this.workspaceRepository.create({
      ...data,
      ownerId,
    });
    const saved = await this.workspaceRepository.save(workspace);

    // Add owner as admin
    await this.memberRepository.save({
      workspaceId: saved.id,
      userId: ownerId,
      role: 'admin',
    });

    return saved;
  }

  async findAllByUser(userId: string) {
    const members = await this.memberRepository.find({
      where: { userId },
      relations: ['workspace'],
    });
    const workspaces = members.map((m) => m.workspace);
    const withCount = await Promise.all(
      workspaces.map(async (w) => {
        const count = await this.memberRepository.count({ where: { workspaceId: w.id } });
        return { ...w, memberCount: count };
      }),
    );
    return withCount;
  }

  async getMembers(workspaceId: string, userId: string) {
    const isMember = await this.memberRepository.findOne({
      where: { workspaceId, userId },
    });
    if (!isMember) {
      throw new ForbiddenException('Bạn không có quyền truy cập workspace này');
    }
    const members = await this.memberRepository.find({
      where: { workspaceId },
      relations: ['user'],
    });
    return members.map((m) => ({
      id: m.id,
      userId: m.userId,
      email: m.user?.email ?? '',
      role: m.role,
    }));
  }

  async findOne(id: string, userId: string) {
    const workspace = await this.workspaceRepository.findOne({
      where: { id },
      relations: ['members', 'members.user', 'tasks'],
    });

    if (!workspace) {
      throw new NotFoundException('Workspace không tồn tại');
    }

    const isMember = await this.memberRepository.findOne({
      where: { workspaceId: id, userId },
    });

    if (!isMember) {
      throw new ForbiddenException('Bạn không có quyền truy cập workspace này');
    }

    return workspace;
  }

  async inviteMember(
    workspaceId: string,
    data: InviteMemberDto,
    currentUserId: string,
  ) {
    const workspace = await this.workspaceRepository.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      throw new NotFoundException('Workspace không tồn tại');
    }

    const currentMember = await this.memberRepository.findOne({
      where: { workspaceId, userId: currentUserId },
    });

    if (currentMember?.role !== 'admin') {
      throw new ForbiddenException('Chỉ admin mới được mời thành viên');
    }

    const invitee = await this.usersService.findByEmail(data.email);
    if (!invitee) {
      throw new NotFoundException('User không tồn tại');
    }

    const existingMember = await this.memberRepository.findOne({
      where: { workspaceId, userId: invitee.id },
    });

    if (existingMember) {
      throw new ConflictException('User đã là thành viên của workspace này');
    }

    const existingInvitation = await this.invitationRepository.findOne({
      where: { workspaceId, inviteeId: invitee.id, status: 'pending' },
    });

    if (existingInvitation) {
      throw new ConflictException('Đã gửi lời mời cho user này rồi');
    }

    const invitation = this.invitationRepository.create({
      workspaceId,
      inviteeId: invitee.id,
      inviterId: currentUserId,
      role: data.role || 'member',
      status: 'pending',
    });

    const saved = await this.invitationRepository.save(invitation);
    const inviter = await this.usersService.findById(currentUserId);

    this.socketRegistry.emitToUser(invitee.id, 'workspace_invitation', {
      id: saved.id,
      workspace: { id: workspace.id, name: workspace.name },
      inviter: { id: currentUserId, email: inviter?.email ?? '' },
      role: saved.role,
      createdAt: saved.createdAt,
    });

    return saved;
  }

  async listMyInvitations(userId: string) {
    const invitations = await this.invitationRepository.find({
      where: { inviteeId: userId, status: 'pending' },
      order: { createdAt: 'DESC' },
    });

    const result = [];
    for (const inv of invitations) {
      const workspace = await this.workspaceRepository.findOne({
        where: { id: inv.workspaceId },
      });
      const inviter = await this.usersService.findById(inv.inviterId);
      if (workspace && inviter) {
        result.push({
          id: inv.id,
          workspace: { id: workspace.id, name: workspace.name },
          inviter: { id: inviter.id, email: inviter.email },
          role: inv.role,
          createdAt: inv.createdAt,
        });
      }
    }
    return result;
  }

  async acceptInvitation(invitationId: string, userId: string) {
    const invitation = await this.invitationRepository.findOne({
      where: { id: invitationId, inviteeId: userId, status: 'pending' },
    });

    if (!invitation) {
      throw new NotFoundException('Lời mời không tồn tại hoặc đã xử lý');
    }

    const workspace = await this.workspaceRepository.findOne({
      where: { id: invitation.workspaceId },
    });

    if (!workspace) {
      throw new NotFoundException('Workspace không tồn tại');
    }

    invitation.status = 'accepted';
    await this.invitationRepository.save(invitation);

    await this.memberRepository.save({
      workspaceId: invitation.workspaceId,
      userId: invitation.inviteeId,
      role: invitation.role,
    });

    const ws = workspace;
    this.socketRegistry.emitToUser(userId, 'workspace_added', {
      workspace: {
        id: ws.id,
        name: ws.name,
        ownerId: ws.ownerId,
        createdAt: ws.createdAt instanceof Date ? ws.createdAt.toISOString() : ws.createdAt,
        updatedAt: ws.updatedAt instanceof Date ? ws.updatedAt.toISOString() : ws.updatedAt,
      },
    });

    return workspace;
  }

  async rejectInvitation(invitationId: string, userId: string) {
    const invitation = await this.invitationRepository.findOne({
      where: { id: invitationId, inviteeId: userId, status: 'pending' },
    });

    if (!invitation) {
      throw new NotFoundException('Lời mời không tồn tại hoặc đã xử lý');
    }

    const workspace = await this.workspaceRepository.findOne({
      where: { id: invitation.workspaceId },
    });
    const invitee = await this.usersService.findById(invitation.inviteeId);

    invitation.status = 'rejected';
    await this.invitationRepository.save(invitation);

    this.socketRegistry.emitToUser(invitation.inviterId, 'invitation_rejected', {
      invitationId: invitation.id,
      workspace: workspace ? { id: workspace.id, name: workspace.name } : null,
      inviteeEmail: invitee?.email ?? '',
    });

    return { success: true };
  }

  async listRejectedInvitationsSent(inviterId: string) {
    const invitations = await this.invitationRepository.find({
      where: { inviterId, status: 'rejected' },
      order: { updatedAt: 'DESC' },
    });
    const result = [];
    for (const inv of invitations) {
      const workspace = await this.workspaceRepository.findOne({
        where: { id: inv.workspaceId },
      });
      const invitee = await this.usersService.findById(inv.inviteeId);
      result.push({
        id: inv.id,
        workspace: workspace ? { id: workspace.id, name: workspace.name } : null,
        inviteeEmail: invitee?.email ?? '',
        rejectedAt: inv.updatedAt,
      });
    }
    return result;
  }

  async removeMember(workspaceId: string, userId: string, currentUserId: string) {
    const workspace = await this.workspaceRepository.findOne({
      where: { id: workspaceId },
    });

    if (!workspace) {
      throw new NotFoundException('Workspace không tồn tại');
    }

    const currentMember = await this.memberRepository.findOne({
      where: { workspaceId, userId: currentUserId },
    });

    if (currentMember?.role !== 'admin') {
      throw new ForbiddenException('Chỉ admin mới được xóa thành viên');
    }

    if (userId === currentUserId) {
      throw new ForbiddenException('Không thể tự xóa khỏi workspace');
    }

    await this.memberRepository.delete({ workspaceId, userId });
  }

  async delete(id: string, userId: string) {
    const workspace = await this.findOne(id, userId);

    if (workspace.ownerId !== userId) {
      throw new ForbiddenException('Chỉ owner mới được xóa workspace');
    }

    await this.workspaceRepository.delete(id);
  }
}