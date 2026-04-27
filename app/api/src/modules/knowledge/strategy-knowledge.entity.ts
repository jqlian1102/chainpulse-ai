import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'strategy_knowledge_base' })
export class StrategyKnowledgeEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'knowledge_type', type: 'varchar', length: 32 })
  knowledge_type!: string;

  @Column({ name: 'setup_type', type: 'varchar', length: 64, nullable: true })
  setup_type!: string | null;

  @Column({ name: 'market_condition', type: 'varchar', length: 64, nullable: true })
  market_condition!: string | null;

  @Column({ name: 'title', type: 'varchar', length: 255 })
  title!: string;

  @Column({ name: 'summary', type: 'text' })
  summary!: string;

  @Column({ name: 'success_pattern', type: 'text', nullable: true })
  success_pattern!: string | null;

  @Column({ name: 'failure_pattern', type: 'text', nullable: true })
  failure_pattern!: string | null;

  @Column({ name: 'suggested_action', type: 'text', nullable: true })
  suggested_action!: string | null;

  @Column({ name: 'sample_size', type: 'int', default: 0 })
  sample_size!: number;

  @Column({ name: 'win_rate', type: 'numeric', precision: 10, scale: 4, nullable: true })
  win_rate!: string | null;

  @Column({ name: 'confidence_level', type: 'varchar', length: 16, nullable: true })
  confidence_level!: string | null;

  @Column({ name: 'source_review_ids', type: 'jsonb', nullable: true })
  source_review_ids!: unknown;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  is_active!: boolean;

  @Column({ name: 'superseded_by', type: 'bigint', nullable: true })
  superseded_by!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at!: Date;
}
