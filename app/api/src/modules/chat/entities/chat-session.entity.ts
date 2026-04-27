import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'chat_sessions' })
export class ChatSessionEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'session_id', type: 'varchar', length: 64, unique: true })
  session_id!: string;

  @Column({ name: 'default_symbol', type: 'varchar', length: 20, default: 'BTCUSDT' })
  default_symbol!: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  title!: string | null;

  @Column({ name: 'message_count', type: 'int', default: 0 })
  message_count!: number;

  @Column({ name: 'last_message_at', type: 'timestamptz', nullable: true })
  last_message_at!: Date | null;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deleted_at!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at!: Date;
}
