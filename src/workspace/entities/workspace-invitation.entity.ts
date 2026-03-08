import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type InvitationStatus = 'pending' | 'accepted' | 'rejected';

@Entity('workspace_invitations')
export class WorkspaceInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'workspace_id', length: 36 })
  workspaceId: string;

  @Column({ name: 'invitee_id', length: 36 })
  inviteeId: string;

  @Column({ name: 'inviter_id', length: 36 })
  inviterId: string;

  @Column({ default: 'member', length: 50 })
  role: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: InvitationStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
