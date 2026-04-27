describe('data-source bootstrap', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  afterEach(() => {
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
    jest.resetModules();
  });

  it('loads DATABASE_URL from the repository .env before constructing the TypeORM DataSource', async () => {
    delete process.env.DATABASE_URL;

    const module = await import('../src/data-source');

    expect(module.default.options).toEqual(
      expect.objectContaining({
        url: expect.stringContaining('btc_ai_agent_codex'),
      }),
    );
  });
});
