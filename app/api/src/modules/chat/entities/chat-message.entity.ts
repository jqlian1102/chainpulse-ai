import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export interface ChatToolCallEntityPayload {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  success?: boolean;
  error?: string | null;
  snapshot_time?: string | null;
}

@Entity({ name: 'chat_messages' })
export class ChatMessageEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'session_id', type: 'varchar', length: 64 })
  session_id!: string;

  @Column({ name: 'message_id', type: 'varchar', length: 64, unique: true })
  message_id!: string;

  @Column({ name: 'client_message_id', type: 'varchar', length: 64, nullable: true })
  client_message_id!: string | null;

  @Column({ type: 'varchar', length: 16 })
  role!: 'user' | 'assistant';

  @Column({ type: 'text', nullable: true })
  content!: string | null;

  @Column({ name: 'tool_calls', type: 'jsonb', nullable: true })
  tool_calls!: ChatToolCallEntityPayload[] | null;

  @Column({ name: 'tool_call_id', type: 'varchar', length: 64, nullable: true })
  tool_call_id!: string | null;

  @Column({ name: 'tools_called', type: 'varchar', array: true, length: 50, nullable: true })
  tools_called!: string[] | null;

  @Column({ name: 'md_skills_used', type: 'varchar', array: true, length: 50, nullable: true })
  md_skills_used!: string[] | null;

  @Column({ name: 'md_refs_loaded', type: 'varchar', array: true, length: 100, nullable: true })
  md_refs_loaded!: string[] | null;

  @Column({ name: 'llm_run_id', type: 'varchar', length: 64, nullable: true })
  llm_run_id!: string | null;

  @Column({ name: 'token_in', type: 'int', nullable: true })
  token_in!: number | null;

  @Column({ name: 'token_out', type: 'int', nullable: true })
  token_out!: number | null;

  @Column({ name: 'latency_ms', type: 'int', nullable: true })
  latency_ms!: number | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
