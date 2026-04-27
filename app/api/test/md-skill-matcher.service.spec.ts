import { MdSkillLoaderService } from '../src/modules/chat/md-skill-loader.service';
import { MdSkillMatcherService } from '../src/modules/chat/md-skill-matcher.service';

describe('MdSkillMatcherService', () => {
  it('matches wyckoff-related questions to the wyckoff skill', async () => {
    const service = new MdSkillMatcherService(new MdSkillLoaderService());

    await expect(service.match('BTC 这段走势像吸筹还是派发？')).resolves.toEqual({
      skill_name: 'wyckoff-trading',
      refs: ['analysis', 'markets'],
    });
  });

  it('returns no skill when keywords do not match', async () => {
    const service = new MdSkillMatcherService(new MdSkillLoaderService());

    await expect(service.match('最近系统状态怎么样？')).resolves.toEqual({
      skill_name: null,
      refs: [],
    });
  });

  it('supports explicit skill invocation by skill name', async () => {
    const service = new MdSkillMatcherService(new MdSkillLoaderService());

    const result = await service.match('请用 $price-action-research 研究下这个走势');

    expect(result.skill_name).toBe('price-action-research');
  });
});
