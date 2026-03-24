import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { SocketRegistry } from '../common/socket-registry';
import { UsersService } from '../common/users/users.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TaskService } from './task.service';

type TaskActivityPayload = {
  action: 'created' | 'updated' | 'deleted';
  workspaceId: string;
  taskId: string;
  taskTitle: string;
  userId: string;
  userEmail: string;
  timestamp: string;
};

@WebSocketGateway({ cors: true })
export class TaskGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private activityByWorkspace = new Map<string, TaskActivityPayload[]>();
  private readonly MAX_ACTIVITIES = 50;

  constructor(
    private taskService: TaskService,
    private workspaceService: WorkspaceService,
    private usersService: UsersService,
    private jwtService: JwtService,
    private socketRegistry: SocketRegistry,
  ) {}

  async handleConnection(client: Socket) {
    const token = client.handshake.auth.token;
    if (!token) {
      client.disconnect();
      return;
    }

    try {
      const payload = this.jwtService.verify(token);
      client.data.user = payload;
      client.data.workspaces = new Set<string>();
      this.socketRegistry.server = this.server;
      client.join(`user:${payload.sub}`);

      // Register user email for personal notifications
      const userInfo = await this.usersService.findById(payload.sub);
      if (userInfo?.email) {
        this.socketRegistry.registerUserEmail(userInfo.email, client.id);
        client.data.userEmail = userInfo.email;
      }
    } catch (e) {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    const workspaces = client.data.workspaces as Set<string> | undefined;
    const user = client.data.user;
    const userEmail = client.data.userEmail;

    // Unregister user email
    if (userEmail) {
      this.socketRegistry.unregisterUserEmail(userEmail, client.id);
    }

    if (workspaces && user?.sub) {
      for (const workspaceId of workspaces) {
        this.server.to(workspaceId).emit('presence_left', {
          workspaceId,
          userId: user.sub,
        });
      }
    }
  }

  @SubscribeMessage('join_workspace')
  async handleJoinWorkspace(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { workspaceId: string },
  ) {
    const user = client.data.user;
    if (!user) {
      client.emit('error', { message: 'Unauthorized' });
      return;
    }

    try {
      await this.workspaceService.findOne(data.workspaceId, user.sub);
      client.join(data.workspaceId);
      (client.data.workspaces as Set<string>).add(data.workspaceId);

      const userInfo = await this.usersService.findById(user.sub);
      const payload = {
        workspaceId: data.workspaceId,
        userId: user.sub,
        email: userInfo?.email ?? '',
      };
      this.server.in(data.workspaceId).emit('presence_joined', payload);

      const recentActivities = this.activityByWorkspace.get(data.workspaceId) ?? [];

      const room = this.server.sockets.adapter.rooms.get(data.workspaceId);
      const onlineUsers: { userId: string; email: string }[] = [];
      if (room) {
        for (const sid of room) {
          const s = this.server.sockets.sockets.get(sid);
          if (s?.data?.user?.sub && s.id !== client.id) {
            const u = await this.usersService.findById(s.data.user.sub);
            onlineUsers.push({ userId: s.data.user.sub, email: u?.email ?? '' });
          }
        }
      }
      client.emit('workspace_joined', {
        workspaceId: data.workspaceId,
        onlineUsers,
        recentActivities,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Access denied to workspace';
      client.emit('error', { message: errorMessage });
    }
  }

  @SubscribeMessage('leave_workspace')
  async handleLeaveWorkspace(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { workspaceId: string },
  ) {
    const user = client.data.user;
    if (!user) return;

    const workspaces = client.data.workspaces as Set<string>;
    if (workspaces?.has(data.workspaceId)) {
      workspaces.delete(data.workspaceId);
      client.leave(data.workspaceId);
      this.server.in(data.workspaceId).emit('presence_left', {
        workspaceId: data.workspaceId,
        userId: user.sub,
      });
    }
  }

  @SubscribeMessage('create_task')
  async handleCreateTask(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: CreateTaskDto,
  ) {
    const user = client.data.user;
    if (!user) {
      client.emit('error', { message: 'Unauthorized' });
      return;
    }

    try {
      const newTask = await this.taskService.create(data, user.sub);
      const userInfo = await this.usersService.findById(user.sub);
      const activityPayload: TaskActivityPayload = {
        action: 'created',
        workspaceId: data.workspaceId,
        taskId: newTask.id,
        taskTitle: newTask.title,
        userId: user.sub,
        userEmail: userInfo?.email ?? '',
        timestamp: new Date().toISOString(),
      };
      this.pushActivity(data.workspaceId, activityPayload);
      this.server.in(data.workspaceId).emit('task_created', newTask);
      this.server.in(data.workspaceId).emit('task_activity', activityPayload);

      // Gửi notification cho toàn bộ workspace
      const workspaceNotification = {
        id: newTask.id,
        type: 'task_created' as const,
        workspaceId: data.workspaceId,
        taskId: newTask.id,
        taskTitle: newTask.title,
        createdBy: user.sub,
        createdByEmail: userInfo?.email ?? '',
        timestamp: new Date().toISOString(),
      };
      this.server.in(data.workspaceId).emit('notification', workspaceNotification);

      // Gửi personal notification cho những người được tag
      if (data.taggedUsers && data.taggedUsers.length > 0) {
        const personalNotification = {
          id: newTask.id,
          type: 'task_tagged' as const,
          workspaceId: data.workspaceId,
          taskId: newTask.id,
          taskTitle: newTask.title,
          createdBy: user.sub,
          createdByEmail: userInfo?.email ?? '',
          taggedUsers: data.taggedUsers,
          timestamp: new Date().toISOString(),
        };

        // Gửi cho từng user được tag
        for (const email of data.taggedUsers) {
          const userSocketIds = this.socketRegistry.getSocketIdsForUser(email);
          for (const socketId of userSocketIds) {
            this.server.to(socketId).emit('personal_notification', personalNotification);
          }
        }
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to create task';
      client.emit('error', { message: errorMessage });
    }
  }

  @SubscribeMessage('update_task')
  async handleUpdateTask(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: UpdateTaskDto & { workspaceId: string; id: string },
  ) {
    const user = client.data.user;
    if (!user) {
      client.emit('error', { message: 'Unauthorized' });
      return;
    }

    try {
      const updatedTask = await this.taskService.update(
        data.id,
        data,
        data.workspaceId,
        user.sub,
      );
      const userInfo = await this.usersService.findById(user.sub);
      const activityPayload: TaskActivityPayload = {
        action: 'updated',
        workspaceId: data.workspaceId,
        taskId: updatedTask.id,
        taskTitle: updatedTask.title,
        userId: user.sub,
        userEmail: userInfo?.email ?? '',
        timestamp: new Date().toISOString(),
      };
      this.pushActivity(data.workspaceId, activityPayload);
      this.server.in(data.workspaceId).emit('task_updated', updatedTask);
      this.server.in(data.workspaceId).emit('task_activity', activityPayload);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to update task';
      client.emit('error', { message: errorMessage });
    }
  }

  @SubscribeMessage('delete_task')
  async handleDeleteTask(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { id: string; workspaceId: string },
  ) {
    const user = client.data.user;
    if (!user) {
      client.emit('error', { message: 'Unauthorized' });
      return;
    }

    try {
      const task = await this.taskService.delete(data.id, data.workspaceId, user.sub);
      const userInfo = await this.usersService.findById(user.sub);
      const activityPayload: TaskActivityPayload = {
        action: 'deleted',
        workspaceId: data.workspaceId,
        taskId: data.id,
        taskTitle: task?.title ?? '',
        userId: user.sub,
        userEmail: userInfo?.email ?? '',
        timestamp: new Date().toISOString(),
      };
      this.pushActivity(data.workspaceId, activityPayload);
      this.server.in(data.workspaceId).emit('task_deleted', { taskId: data.id, workspaceId: data.workspaceId });
      this.server.in(data.workspaceId).emit('task_activity', activityPayload);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete task';
      client.emit('error', { message: errorMessage });
    }
  }

  private pushActivity(workspaceId: string, activity: TaskActivityPayload) {
    const list = this.activityByWorkspace.get(workspaceId) ?? [];
    list.unshift(activity);
    this.activityByWorkspace.set(workspaceId, list.slice(0, this.MAX_ACTIVITIES));
  }
}