import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'alerts' })
export class AlertEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'signal_uuid', type: 'varchar', length: 64, nullable: true })
  signal_uuid!: string | null;

  @Column({ type: 'varchar', length: 16 })
  channel!: string;

  @Column({ name: 'alert_type', type: 'varchar', length: 32 })
  alert_type!: string;

  @Column({ name: 'content_text', type: 'text', nullable: true })
  content_text!: string | null;

  @Column({ name: 'delivery_status', type: 'varchar', length: 16, default: 'pending' })
  delivery_status!: string;

  @Column({ name: 'retry_count', type: 'int', default: 0 })
  retry_count!: number;

  @Column({ name: 'max_retries', type: 'int', default: 3 })
  max_retries!: number;

  @Column({ name: 'next_retry_at', type: 'timestamptz', nullable: true })
  next_retry_at!: Date | null;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  delivered_at!: Date | null;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at!: Date;
}
