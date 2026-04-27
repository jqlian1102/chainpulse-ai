import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'trade_reviews' })
export class TradeReviewEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'trade_uuid', type: 'varchar', length: 64 })
  trade_uuid!: string;

  @Column({ name: 'review_time', type: 'timestamptz' })
  review_time!: Date;

  @Column({ name: 'execution_quality', type: 'varchar', length: 32, nullable: true })
  execution_quality!: string | null;

  @Column({ name: 'outcome_quality', type: 'varchar', length: 32, nullable: true })
  outcome_quality!: string | null;

  @Column({ name: 'model_effectiveness', type: 'text', nullable: true })
  model_effectiveness!: string | null;

  @Column({ name: 'ai_summary', type: 'text', nullable: true })
  ai_summary!: string | null;

  @Column({ name: 'key_lesson', type: 'text', nullable: true })
  key_lesson!: string | null;

  @Column({ name: 'improvement_suggestions', type: 'text', nullable: true })
  improvement_suggestions!: string | null;

  @Column({ name: 'tags', type: 'jsonb', nullable: true })
  tags!: unknown;

  @Column({ name: 'review_status', type: 'varchar', length: 16, default: 'completed' })
  review_status!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
