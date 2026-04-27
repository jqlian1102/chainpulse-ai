import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'environment_snapshots' })
export class EnvironmentSnapshotEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ type: 'varchar', length: 32 })
  symbol!: string;

  @Column({ name: 'snapshot_time', type: 'timestamptz' })
  snapshot_time!: Date;

  @Column({ name: 'environment_label', type: 'varchar', length: 64 })
  environment_label!: string;

  @Column({ name: 'environment_confidence', type: 'numeric', precision: 10, scale: 4, nullable: true })
  environment_confidence!: string | null;

  @Column({ name: 'strategy_bias', type: 'varchar', length: 32, nullable: true })
  strategy_bias!: string | null;

  @Column({ name: 'trade_permission', type: 'boolean' })
  trade_permission!: boolean;

  @Column({ name: 'no_trade_reason', type: 'text', nullable: true })
  no_trade_reason!: string | null;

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

  @Column({ name: 'risk_level', type: 'varchar', length: 16, nullable: true })
  risk_level!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
