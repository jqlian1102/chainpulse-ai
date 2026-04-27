import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'market_candles' })
export class MarketCandleEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ type: 'varchar', length: 32 })
  symbol!: string;

  @Column({ type: 'varchar', length: 8 })
  timeframe!: string;

  @Column({ name: 'candle_time', type: 'timestamptz' })
  candle_time!: Date;

  @Column({ type: 'numeric', precision: 20, scale: 8 })
  open!: string;

  @Column({ type: 'numeric', precision: 20, scale: 8 })
  high!: string;

  @Column({ type: 'numeric', precision: 20, scale: 8 })
  low!: string;

  @Column({ type: 'numeric', precision: 20, scale: 8 })
  close!: string;

  @Column({ type: 'numeric', precision: 28, scale: 8 })
  volume!: string;

  @Column({ type: 'varchar', length: 32, default: 'binance' })
  source!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
