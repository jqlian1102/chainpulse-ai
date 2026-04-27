import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'period_reviews' })
export class PeriodReviewEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'review_type', type: 'varchar', length: 16 })
  review_type!: string;

  @Column({ name: 'period_start', type: 'timestamptz' })
  period_start!: Date;

  @Column({ name: 'period_end', type: 'timestamptz' })
  period_end!: Date;

  @Column({ name: 'total_trades', type: 'int', nullable: true })
  total_trades!: number | null;

  @Column({ name: 'win_rate', type: 'numeric', precision: 10, scale: 4, nullable: true })
  win_rate!: string | null;

  @Column({ name: 'avg_rr', type: 'numeric', precision: 10, scale: 4, nullable: true })
  avg_rr!: string | null;

  @Column({ name: 'best_setup_type', type: 'varchar', length: 64, nullable: true })
  best_setup_type!: string | null;

  @Column({ name: 'worst_setup_type', type: 'varchar', length: 64, nullable: true })
  worst_setup_type!: string | null;

  @Column({ name: 'summary', type: 'jsonb', nullable: true })
  summary!: unknown;

  @Column({ name: 'high_risk_patterns', type: 'jsonb', nullable: true })
  high_risk_patterns!: unknown;

  @Column({ name: 'execution_biases', type: 'jsonb', nullable: true })
  execution_biases!: unknown;

  @Column({ name: 'review_status', type: 'varchar', length: 16, default: 'completed' })
  review_status!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
