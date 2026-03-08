import { DataSource } from 'typeorm';
import { User } from './src/common/users/entities/user.entity';
import { Task } from './src/task/entities/task.entity';
import { WorkspaceMember } from './src/workspace/entities/workspace-member.entity';
import { Workspace } from './src/workspace/entities/workspace.entity';

export const AppDataSource = new DataSource({
  type: 'mysql',
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT, 10) || 3306,
  username: process.env.DATABASE_USER || 'root',
  password: process.env.DATABASE_PASSWORD || '123123',
  database: process.env.DATABASE_NAME || 'task_system',
  entities: [User, Workspace, WorkspaceMember, Task],
  migrations: [__dirname + '/src/migrations/*{.ts,.js}'],
  subscribers: [__dirname + '/src/subscriber/*{.ts,.js}'],
  synchronize: process.env.NODE_ENV !== 'production',
  logging: process.env.NODE_ENV === 'development',
  charset: 'utf8mb4_unicode_ci',
  timezone: '+07:00',
});

