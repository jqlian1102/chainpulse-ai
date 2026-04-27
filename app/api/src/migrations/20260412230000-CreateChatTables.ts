import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateChatTables20260412230000 implements MigrationInterface {
  name = 'CreateChatTables20260412230000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE chat_sessions (
        id BIGSERIAL PRIMARY KEY,
        session_id VARCHAR(64) NOT NULL UNIQUE,
        default_symbol VARCHAR(20) NOT NULL DEFAULT 'BTCUSDT',
        title VARCHAR(120),
        message_count INT NOT NULL DEFAULT 0,
        last_message_at TIMESTAMPTZ,
        deleted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX idx_chat_sessions_updated ON chat_sessions (updated_at DESC)
      WHERE deleted_at IS NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE chat_messages (
        id BIGSERIAL PRIMARY KEY,
        session_id VARCHAR(64) NOT NULL REFERENCES chat_sessions(session_id),
        message_id VARCHAR(64) NOT NULL UNIQUE,
        client_message_id VARCHAR(64),
        role VARCHAR(16) NOT NULL,
        content TEXT,
        tool_calls JSONB,
        tool_call_id VARCHAR(64),
        tools_called VARCHAR(50)[],
        md_skills_used VARCHAR(50)[],
        md_refs_loaded VARCHAR(100)[],
        llm_run_id VARCHAR(64),
        token_in INT,
        token_out INT,
        latency_ms INT,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX idx_chat_messages_client_id ON chat_messages (client_message_id)
      WHERE client_message_id IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX idx_chat_messages_session ON chat_messages (session_id, created_at);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_chat_messages_session;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_chat_messages_client_id;`);
    await queryRunner.query(`DROP TABLE IF EXISTS chat_messages;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_chat_sessions_updated;`);
    await queryRunner.query(`DROP TABLE IF EXISTS chat_sessions;`);
  }
}
