import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { SocketModule } from './common/socket.module';
import { UsersModule } from './common/users/users.module';
import { databaseConfig } from './config/database.config';
import { TaskModule } from './task/task.module';
import { WorkspaceModule } from './workspace/workspace.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRoot(databaseConfig()),
    SocketModule,
    AuthModule,
    WorkspaceModule,
    TaskModule,
    UsersModule,
  ],
})
export class AppModule {}