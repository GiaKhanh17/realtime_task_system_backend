import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UsersService } from '../common/users/users.service';
import { WorkspaceMember } from '../workspace/entities/workspace-member.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { Task } from './entities/task.entity';

@Injectable()
export class TaskService {
  constructor(
    @InjectRepository(Task)
    private taskRepository: Repository<Task>,
    @InjectRepository(WorkspaceMember)
    private memberRepository: Repository<WorkspaceMember>,
    private usersService: UsersService,
  ) {}

  async create(data: CreateTaskDto, userId: string) {
    const taskData = {
      ...data,
      createdBy: userId,
      deadline: data.deadline ? new Date(data.deadline) : undefined,
      taggedUsers: data.taggedUsers ?? [],
    };
    const task = this.taskRepository.create(taskData);
    return this.taskRepository.save(task);
  }

  async findAll(workspaceId: string, userId: string) {
    const tasks = await this.taskRepository.find({
      where: { workspaceId },
      order: { position: 'ASC', createdAt: 'DESC' },
    });

    // Verify user has access
    const workspace = await this.taskRepository
      .createQueryBuilder('task')
      .innerJoin('task.workspace', 'workspace')
      .innerJoin('workspace.members', 'member')
      .where('member.userId = :userId', { userId })
      .andWhere('task.workspaceId = :workspaceId', { workspaceId })
      .getOne();

    if (!workspace) {
      throw new ForbiddenException('Bạn không có quyền truy cập workspace này');
    }

    return tasks;
  }

  async findOne(id: string, workspaceId: string, userId: string) {
    const task = await this.taskRepository.findOne({
      where: { id, workspaceId },
    });

    if (!task) {
      throw new NotFoundException('Task không tồn tại');
    }

    // Verify access
    const workspace = await this.taskRepository
      .createQueryBuilder('task')
      .innerJoin('task.workspace', 'workspace')
      .innerJoin('workspace.members', 'member')
      .where('member.userId = :userId', { userId })
      .andWhere('task.workspaceId = :workspaceId', { workspaceId })
      .getOne();

    if (!workspace) {
      throw new ForbiddenException('Bạn không có quyền truy cập workspace này');
    }

    return task;
  }

  async update(
    id: string,
    updateDto: UpdateTaskDto,
    workspaceId: string,
    userId: string,
  ) {
    const task = await this.findOne(id, workspaceId, userId);

    // Check version for optimistic locking
    if (updateDto.version && task.version !== updateDto.version) {
      throw new ConflictException('Task đã được cập nhật bởi người khác');
    }

    if (updateDto.deadline) {
      updateDto.deadline = new Date(updateDto.deadline).toISOString();
    }

    if (updateDto.taggedUsers) {
      const currentUser = await this.usersService.findById(userId);
      const currentUserEmail = currentUser?.email?.toLowerCase();
      if (currentUserEmail) {
        const currentlyTagged = (task.taggedUsers ?? []).map((t) => t.toLowerCase()).includes(currentUserEmail);
        const willBeTagged = updateDto.taggedUsers.map((t) => t.toLowerCase()).includes(currentUserEmail);

        if (currentlyTagged && !willBeTagged) {
          const member = await this.memberRepository.findOne({ where: { workspaceId, userId } });
          if (member?.role !== 'admin') {
            throw new ForbiddenException('Bạn không thể bỏ mình ra khỏi người được tag, chỉ admin mới được thay đổi.');
          }
        }
      }
    }

    Object.assign(task, updateDto);
    task.version = task.version + 1;
    task.updatedAt = new Date();

    return this.taskRepository.save(task);
  }

  async delete(id: string, workspaceId: string, userId: string) {
    const task = await this.findOne(id, workspaceId, userId);
    await this.taskRepository.delete(id);
    return task;
  }
}