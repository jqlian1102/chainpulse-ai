import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'signal_events' })
export class SignalEventEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'signal_uuid', type: 'varchar', length: 64 })
  signal_uuid!: string;

  @Column({ name: 'event_type', type: 'varchar', length: 32 })
  event_type!: string;

  @Column({ name: 'from_status', type: 'varchar', length: 32, nullable: true })
  from_status!: string | null;

  @Column({ name: 'to_status', type: 'varchar', length: 32, nullable: true })
  to_status!: string | null;

  @Column({ name: 'event_time', type: 'timestamptz' })
  event_time!: Date;

  @Column({ name: 'event_payload', type: 'jsonb', nullable: true })
  event_payload!: unknown;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
