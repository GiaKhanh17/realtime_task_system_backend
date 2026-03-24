import { Injectable } from '@nestjs/common';
import { Server } from 'socket.io';

@Injectable()
export class SocketRegistry {
  server: Server | null = null;
  private userEmailToSocketIds = new Map<string, Set<string>>();

  emitToUser(userId: string, event: string, data: any) {
    if (this.server) {
      this.server.to(`user:${userId}`).emit(event, data);
    }
  }

  registerUserEmail(userEmail: string, socketId: string) {
    if (!this.userEmailToSocketIds.has(userEmail)) {
      this.userEmailToSocketIds.set(userEmail, new Set());
    }
    this.userEmailToSocketIds.get(userEmail)!.add(socketId);
  }

  unregisterUserEmail(userEmail: string, socketId: string) {
    const set = this.userEmailToSocketIds.get(userEmail);
    if (set) {
      set.delete(socketId);
      if (set.size === 0) {
        this.userEmailToSocketIds.delete(userEmail);
      }
    }
  }

  getSocketIdsForUser(userEmail: string): string[] {
    const set = this.userEmailToSocketIds.get(userEmail);
    return set ? Array.from(set) : [];
  }
}
