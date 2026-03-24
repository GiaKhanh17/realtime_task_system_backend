import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../common/users/entities/user.entity';
import { Workspace } from '../../workspace/entities/workspace.entity';

@Entity('tasks')
export class Task {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'workspace_id', length: 36 })
  workspaceId: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: 'TODO', length: 50 })
  status: string;

  @Column({ default: 0 })
  position: number;

  @Column({ type: 'datetime', nullable: true })
  deadline?: Date;

  @Column({ type: 'simple-array', nullable: true })
  taggedUsers?: string[];

  @Column({ name: 'created_by', length: 36 })
  createdBy: string;

  @ManyToOne(() => User, (user) => user.createdTasks)
  @JoinColumn({ name: 'created_by' })
  createdByUser: User;

  @ManyToOne(() => Workspace, (workspace) => workspace.tasks)
  @JoinColumn({ name: 'workspace_id' })
  workspace: Workspace;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ default: 0 })
  version: number;
}