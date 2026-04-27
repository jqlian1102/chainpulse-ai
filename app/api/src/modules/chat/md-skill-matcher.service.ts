import { Injectable } from '@nestjs/common';

import { MdSkillLoaderService } from './md-skill-loader.service';

export interface MatchedSkillResult {
  skill_name: string | null;
  refs: string[];
}

@Injectable()
export class MdSkillMatcherService {
  constructor(private readonly skillLoader: MdSkillLoaderService) {}

  async match(message: string): Promise<MatchedSkillResult> {
    const skills = await this.skillLoader.listSkillMetadata();
    const normalizedMessage = message.toLowerCase();
    let bestMatch: { name: string; refs: string[]; score: number; explicit: boolean } | null = null;

    for (const skill of skills) {
      const explicit = this.hasExplicitSkillMention(normalizedMessage, skill.name, skill.display_name);
      const keywordScore = skill.keywords.reduce(
        (total, keyword) =>
          total + (normalizedMessage.includes(keyword.toLowerCase()) ? 1 : 0),
        0,
      );
      const score = keywordScore + (explicit ? 1_000 : 0);

      if (score <= 0) {
        continue;
      }

      const matchedRefs = Object.entries(skill.references)
        .map(([name, meta]) => ({
          name,
          score: (meta.keywords ?? []).reduce(
            (total, keyword) =>
              total + (normalizedMessage.includes(keyword.toLowerCase()) ? 1 : 0),
            0,
          ),
        }))
        .filter((item) => item.score > 0)
        .sort((left, right) => right.score - left.score)
        .slice(0, 2)
        .map((item) => item.name);
      const refs =
        matchedRefs.length > 0 ? matchedRefs : explicit ? Object.keys(skill.references).slice(0, 2) : [];

      if (
        !bestMatch ||
        score > bestMatch.score ||
        (score === bestMatch.score && explicit && !bestMatch.explicit)
      ) {
        bestMatch = {
          name: skill.name,
          refs,
          score,
          explicit,
        };
      }
    }

    return {
      skill_name: bestMatch?.name ?? null,
      refs: bestMatch?.refs ?? [],
    };
  }

  private hasExplicitSkillMention(message: string, skillName: string, displayName: string): boolean {
    const normalizedSkillName = skillName.toLowerCase();
    const normalizedDisplayName = displayName.toLowerCase();

    return (
      message.includes(`$${normalizedSkillName}`) ||
      message.includes(normalizedSkillName) ||
      (normalizedDisplayName !== normalizedSkillName && message.includes(normalizedDisplayName))
    );
  }
}
