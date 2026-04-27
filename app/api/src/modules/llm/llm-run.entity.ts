import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'llm_runs' })
export class LlmRunEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'run_uuid', type: 'varchar', length: 64, unique: true })
  run_uuid!: string;

  @Column({ name: 'task_type', type: 'varchar', length: 32 })
  task_type!: string;

  @Column({ name: 'related_entity_type', type: 'varchar', length: 32, nullable: true })
  related_entity_type!: string | null;

  @Column({ name: 'related_entity_id', type: 'varchar', length: 64, nullable: true })
  related_entity_id!: string | null;

  @Column({ name: 'model_name', type: 'varchar', length: 64 })
  model_name!: string;

  @Column({ name: 'prompt_version', type: 'varchar', length: 32, nullable: true })
  prompt_version!: string | null;

  @Column({ name: 'input_payload', type: 'jsonb', nullable: true })
  input_payload!: Record<string, unknown> | null;

  @Column({ name: 'output_payload', type: 'jsonb', nullable: true })
  output_payload!: Record<string, unknown> | null;

  @Column({ name: 'token_in', type: 'int', nullable: true })
  token_in!: number | null;

  @Column({ name: 'token_out', type: 'int', nullable: true })
  token_out!: number | null;

  @Column({ name: 'latency_ms', type: 'int', nullable: true })
  latency_ms!: number | null;

  @Column({ name: 'status', type: 'varchar', length: 16 })
  status!: string;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
