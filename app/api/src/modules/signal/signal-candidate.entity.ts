import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'signal_candidates' })
export class SignalCandidateEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'signal_uuid', type: 'varchar', length: 64, unique: true })
  signal_uuid!: string;

  @Column({ type: 'varchar', length: 32 })
  symbol!: string;

  @Column({ name: 'setup_type', type: 'varchar', length: 64 })
  setup_type!: string;

  @Column({ type: 'varchar', length: 8 })
  direction!: string;

  @Column({ name: 'environment_label', type: 'varchar', length: 64, nullable: true })
  environment_label!: string | null;

  @Column({ name: 'context_4h', type: 'varchar', length: 64, nullable: true })
  context_4h!: string | null;

  @Column({ name: 'context_1h', type: 'varchar', length: 64, nullable: true })
  context_1h!: string | null;

  @Column({ name: 'context_15m', type: 'varchar', length: 64, nullable: true })
  context_15m!: string | null;

  @Column({ name: 'context_5m', type: 'varchar', length: 64, nullable: true })
  context_5m!: string | null;

  @Column({ name: 'alignment_status', type: 'varchar', length: 32, nullable: true })
  alignment_status!: string | null;

  @Column({ name: 'trigger_status', type: 'varchar', length: 32, nullable: true })
  trigger_status!: string | null;

  @Column({ name: 'invalidation_status', type: 'varchar', length: 32, nullable: true })
  invalidation_status!: string | null;

  @Column({ name: 'entry_zone_low', type: 'numeric', precision: 20, scale: 8, nullable: true })
  entry_zone_low!: string | null;

  @Column({ name: 'entry_zone_high', type: 'numeric', precision: 20, scale: 8, nullable: true })
  entry_zone_high!: string | null;

  @Column({ name: 'stop_loss', type: 'numeric', precision: 20, scale: 8, nullable: true })
  stop_loss!: string | null;

  @Column({ name: 'take_profit_1', type: 'numeric', precision: 20, scale: 8, nullable: true })
  take_profit_1!: string | null;

  @Column({ name: 'take_profit_2', type: 'numeric', precision: 20, scale: 8, nullable: true })
  take_profit_2!: string | null;

  @Column({ name: 'rr_estimate', type: 'numeric', precision: 10, scale: 4, nullable: true })
  rr_estimate!: string | null;

  @Column({ name: 'rule_score', type: 'numeric', precision: 10, scale: 4, nullable: true })
  rule_score!: string | null;

  @Column({ name: 'llm_score', type: 'numeric', precision: 10, scale: 4, nullable: true })
  llm_score!: string | null;

  @Column({ name: 'final_score', type: 'numeric', precision: 10, scale: 4, nullable: true })
  final_score!: string | null;

  @Column({ name: 'confidence_level', type: 'varchar', length: 16, nullable: true })
  confidence_level!: string | null;

  @Column({ name: 'position_hint', type: 'varchar', length: 16, nullable: true })
  position_hint!: string | null;

  @Column({ name: 'push_decision', type: 'boolean', default: false })
  push_decision!: boolean;

  @Column({ name: 'signal_status', type: 'varchar', length: 32, default: 'created' })
  signal_status!: string;

  @Column({ name: 'risk_flags', type: 'jsonb', nullable: true })
  risk_flags!: unknown;

  @Column({ name: 'score_breakdown', type: 'jsonb', nullable: true })
  score_breakdown!: unknown;

  @Column({ name: 'do_reason', type: 'text', nullable: true })
  do_reason!: string | null;

  @Column({ name: 'no_trade_reason', type: 'text', nullable: true })
  no_trade_reason!: string | null;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expires_at!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at!: Date;
}
