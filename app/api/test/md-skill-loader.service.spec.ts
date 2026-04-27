import { MdSkillLoaderService } from '../src/modules/chat/md-skill-loader.service';

describe('MdSkillLoaderService', () => {
  it('discovers multiple skills from the skills directory', async () => {
    const service = new MdSkillLoaderService();

    const skills = await service.listSkillMetadata();
    const names = skills.map((item) => item.name);

    expect(names).toContain('wyckoff-trading');
    expect(names).toContain('price-action-research');
  });

  it('loads the wyckoff skill and requested references', async () => {
    const service = new MdSkillLoaderService();

    const result = await service.loadSkill('wyckoff-trading', ['analysis']);

    expect(result.skill.name).toBe('wyckoff-trading');
    expect(result.skill.display_name).toBe('威科夫交易分析');
    expect(result.references[0]?.name).toBe('analysis');
    expect(result.references[0]?.content.length).toBeGreaterThan(10);
  });

  it('loads non-wyckoff skills and supports nested references', async () => {
    const service = new MdSkillLoaderService();

    const result = await service.loadSkill('price-action-research', ['concepts/trend-context']);

    expect(result.skill.name).toBe('price-action-research');
    expect(result.skill.display_name).toBe('价格行为研究');
    expect(result.references[0]?.name).toBe('concepts/trend-context');
    expect(result.references[0]?.content.length).toBeGreaterThan(10);
  });
});
