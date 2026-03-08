import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    Put,
    Query,
    Request,
    UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { WorkspaceAccessGuard } from '../common/guards/workspace-access.guard';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TaskService } from './task.service';

@Controller('tasks')
@UseGuards(JwtAuthGuard)
export class TaskController {
  constructor(private taskService: TaskService) {}

  @Post()
  @UseGuards(WorkspaceAccessGuard)
  async create(
    @Body() createDto: CreateTaskDto,
    @Request() req,
    @Query('workspaceId') workspaceId: string,
  ) {
    return this.taskService.create({ ...createDto, workspaceId }, req.user.id);
  }

  @Get()
  @UseGuards(WorkspaceAccessGuard)
  async findAll(
    @Query('workspaceId') workspaceId: string,
    @Request() req,
  ) {
    return this.taskService.findAll(workspaceId, req.user.id);
  }

  @Get(':id')
  @UseGuards(WorkspaceAccessGuard)
  async findOne(
    @Param('id') id: string,
    @Request() req,
    @Query('workspaceId') workspaceId: string,
  ) {
    return this.taskService.findOne(id, workspaceId, req.user.id);
  }

  @Put(':id')
  @UseGuards(WorkspaceAccessGuard)
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateTaskDto,
    @Request() req,
    @Query('workspaceId') workspaceId: string,
  ) {
    return this.taskService.update(id, updateDto, workspaceId, req.user.id);
  }

  @Delete(':id')
  @UseGuards(WorkspaceAccessGuard)
  async delete(
    @Param('id') id: string,
    @Request() req,
    @Query('workspaceId') workspaceId: string,
  ) {
    return this.taskService.delete(id, workspaceId, req.user.id);
  }
}