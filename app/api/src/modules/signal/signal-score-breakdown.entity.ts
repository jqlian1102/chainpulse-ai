import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'signal_score_breakdowns' })
export class SignalScoreBreakdownEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'signal_uuid', type: 'varchar', length: 64 })
  signal_uuid!: string;

  @Column({ name: 'score_item', type: 'varchar', length: 64 })
  score_item!: string;

  @Column({ name: 'score_value', type: 'numeric', precision: 10, scale: 4 })
  score_value!: string;

  @Column({ name: 'max_value', type: 'numeric', precision: 10, scale: 4 })
  max_value!: string;

  @Column({ name: 'score_source', type: 'varchar', length: 16 })
  score_source!: string;

  @Column({ name: 'score_reason', type: 'text', nullable: true })
  score_reason!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
