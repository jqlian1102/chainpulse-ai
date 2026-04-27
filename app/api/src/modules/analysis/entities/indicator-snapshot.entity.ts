import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'indicator_snapshots' })
export class IndicatorSnapshotEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ type: 'varchar', length: 32 })
  symbol!: string;

  @Column({ type: 'varchar', length: 8 })
  timeframe!: string;

  @Column({ name: 'snapshot_time', type: 'timestamptz' })
  snapshot_time!: Date;

  @Column({ type: 'numeric', precision: 20, scale: 8, nullable: true })
  ema7!: string | null;

  @Column({ type: 'numeric', precision: 20, scale: 8, nullable: true })
  ema21!: string | null;

  @Column({ type: 'numeric', precision: 20, scale: 8, nullable: true })
  ema55!: string | null;

  @Column({ type: 'numeric', precision: 20, scale: 8, nullable: true })
  ema100!: string | null;

  @Column({ type: 'numeric', precision: 20, scale: 8, nullable: true })
  ema200!: string | null;

  @Column({ type: 'numeric', precision: 20, scale: 8, nullable: true })
  atr!: string | null;

  @Column({ name: 'volatility_score', type: 'numeric', precision: 10, scale: 4, nullable: true })
  volatility_score!: string | null;

  @Column({ name: 'trend_slope_score', type: 'numeric', precision: 10, scale: 4, nullable: true })
  trend_slope_score!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
