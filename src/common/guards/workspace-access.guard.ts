import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WorkspaceService } from '../../workspace/workspace.service';

@Injectable()
export class WorkspaceAccessGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private workspaceService: WorkspaceService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const workspaceId =
      request.params.workspaceId ??
      request.params.id ??
      request.query.workspaceId;

    if (!workspaceId || !user) {
      return false;
    }

    try {
      await this.workspaceService.findOne(workspaceId, user.id);
      return true;
    } catch (error) {
      throw new ForbiddenException('Bạn không có quyền truy cập workspace này');
    }
  }
}