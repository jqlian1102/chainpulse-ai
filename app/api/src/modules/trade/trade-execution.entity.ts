import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'trade_executions' })
export class TradeExecutionEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'trade_uuid', type: 'varchar', length: 64, unique: true })
  trade_uuid!: string;

  @Column({ name: 'signal_uuid', type: 'varchar', length: 64, nullable: true })
  signal_uuid!: string | null;

  @Column({ type: 'varchar', length: 32 })
  symbol!: string;

  @Column({ type: 'varchar', length: 8 })
  direction!: string;

  @Column({ name: 'entered_at', type: 'timestamptz', nullable: true })
  entered_at!: Date | null;

  @Column({ name: 'entry_price', type: 'numeric', precision: 20, scale: 8, nullable: true })
  entry_price!: string | null;

  @Column({ name: 'exited_at', type: 'timestamptz', nullable: true })
  exited_at!: Date | null;

  @Column({ name: 'exit_price', type: 'numeric', precision: 20, scale: 8, nullable: true })
  exit_price!: string | null;

  @Column({ name: 'stop_loss', type: 'numeric', precision: 20, scale: 8, nullable: true })
  stop_loss!: string | null;

  @Column({ name: 'take_profit', type: 'numeric', precision: 20, scale: 8, nullable: true })
  take_profit!: string | null;

  @Column({ name: 'result_label', type: 'varchar', length: 32, nullable: true })
  result_label!: string | null;

  @Column({ name: 'pnl_amount', type: 'numeric', precision: 20, scale: 8, nullable: true })
  pnl_amount!: string | null;

  @Column({ name: 'pnl_percent', type: 'numeric', precision: 10, scale: 4, nullable: true })
  pnl_percent!: string | null;

  @Column({ name: 'rr_realized', type: 'numeric', precision: 10, scale: 4, nullable: true })
  rr_realized!: string | null;

  @Column({ name: 'executed_by_user', type: 'boolean', default: true })
  executed_by_user!: boolean;

  @Column({ name: 'followed_plan', type: 'boolean', nullable: true })
  followed_plan!: boolean | null;

  @Column({ name: 'execution_notes', type: 'text', nullable: true })
  execution_notes!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at!: Date;
}
