import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'structure_snapshots' })
export class StructureSnapshotEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ type: 'varchar', length: 32 })
  symbol!: string;

  @Column({ type: 'varchar', length: 8 })
  timeframe!: string;

  @Column({ name: 'snapshot_time', type: 'timestamptz' })
  snapshot_time!: Date;

  @Column({ name: 'structure_label', type: 'varchar', length: 64, nullable: true })
  structure_label!: string | null;

  @Column({ name: 'recent_high', type: 'numeric', precision: 20, scale: 8, nullable: true })
  recent_high!: string | null;

  @Column({ name: 'recent_low', type: 'numeric', precision: 20, scale: 8, nullable: true })
  recent_low!: string | null;

  @Column({ name: 'breakout_status', type: 'varchar', length: 32, nullable: true })
  breakout_status!: string | null;

  @Column({ name: 'fake_break_status', type: 'varchar', length: 32, nullable: true })
  fake_break_status!: string | null;

  @Column({ name: 'structure_health', type: 'varchar', length: 32, nullable: true })
  structure_health!: string | null;

  @Column({ name: 'support_zone_low', type: 'numeric', precision: 20, scale: 8, nullable: true })
  support_zone_low!: string | null;

  @Column({ name: 'support_zone_high', type: 'numeric', precision: 20, scale: 8, nullable: true })
  support_zone_high!: string | null;

  @Column({ name: 'resistance_zone_low', type: 'numeric', precision: 20, scale: 8, nullable: true })
  resistance_zone_low!: string | null;

  @Column({ name: 'resistance_zone_high', type: 'numeric', precision: 20, scale: 8, nullable: true })
  resistance_zone_high!: string | null;

  @Column({ name: 'distance_to_support', type: 'numeric', precision: 20, scale: 8, nullable: true })
  distance_to_support!: string | null;

  @Column({ name: 'distance_to_resistance', type: 'numeric', precision: 20, scale: 8, nullable: true })
  distance_to_resistance!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
