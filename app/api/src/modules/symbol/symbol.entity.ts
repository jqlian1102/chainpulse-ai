import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'symbols' })
export class SymbolEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ type: 'varchar', length: 32, unique: true })
  symbol!: string;

  @Column({ name: 'base_asset', type: 'varchar', length: 16 })
  base_asset!: string;

  @Column({ name: 'quote_asset', type: 'varchar', length: 16 })
  quote_asset!: string;

  @Column({ name: 'market_type', type: 'varchar', length: 16, default: 'perp' })
  market_type!: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  is_active!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updated_at!: Date;
}
