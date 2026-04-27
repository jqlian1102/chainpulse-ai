import { Injectable } from '@nestjs/common';
import { readFile, readdir } from 'fs/promises';
import { resolve } from 'path';

interface SkillReferenceMeta {
  keywords?: string[];
  description?: string;
}

interface SkillFrontmatter {
  name: string;
  display_name: string;
  description?: string;
  keywords: string[];
  references: Record<string, SkillReferenceMeta>;
}

export interface LoadedSkillBundle {
  skill: SkillFrontmatter & { content: string };
  references: Array<{ name: string; content: string; description: string | null }>;
}

@Injectable()
export class MdSkillLoaderService {
  private readonly skillsRoot = resolve(__dirname, '../../../../../skills');
  private readonly cache = new Map<string, string>();

  async listSkillMetadata(): Promise<SkillFrontmatter[]> {
    const skillNames = await this.listSkillNames();
    const metadata = await Promise.all(
      skillNames.map(async (name) => {
        try {
          const { frontmatter } = await this.readSkillDocument(name);
          return frontmatter;
        } catch (error) {
          if (this.isNotFoundError(error)) {
            return null;
          }

          throw error;
        }
      }),
    );

    return metadata.filter((item): item is SkillFrontmatter => item !== null);
  }

  async loadSkill(name: string, refs: string[]): Promise<LoadedSkillBundle> {
    let parsedSkill: { frontmatter: SkillFrontmatter; body: string };

    try {
      parsedSkill = await this.readSkillDocument(name);
    } catch (error) {
      if (this.isNotFoundError(error)) {
        throw new Error(`unknown skill: ${name}`);
      }

      throw error;
    }

    const { frontmatter, body } = parsedSkill;
    const requestedRefs = refs.slice(0, 2).filter((ref) => ref in frontmatter.references);

    const references = await Promise.all(
      requestedRefs.map(async (ref) => {
        const refPath = resolve(this.skillsRoot, name, 'references', `${ref}.md`);
        let content: string;

        try {
          content = await this.readCached(refPath);
        } catch (error) {
          if (this.isNotFoundError(error)) {
            return null;
          }

          throw error;
        }

        return {
          name: ref,
          content: this.limitText(content, 4_000),
          description: frontmatter.references[ref]?.description ?? null,
        };
      }),
    );

    return {
      skill: {
        ...frontmatter,
        content: this.limitText(body, 12_000),
      },
      references: references.filter(
        (item): item is { name: string; content: string; description: string | null } =>
          item !== null,
      ),
    };
  }

  private async listSkillNames(): Promise<string[]> {
    let entries: Array<{ name: string; isDirectory(): boolean }>;

    try {
      entries = await readdir(this.skillsRoot, { withFileTypes: true, encoding: 'utf8' });
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return [];
      }

      throw error;
    }

    const skillCandidates = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory())
        .map(async (entry) => {
          const skillPath = resolve(this.skillsRoot, entry.name, 'SKILL.md');

          try {
            await this.readCached(skillPath);
            return entry.name;
          } catch (error) {
            if (this.isNotFoundError(error)) {
              return null;
            }

            throw error;
          }
        }),
    );

    return skillCandidates
      .filter((name): name is string => name !== null)
      .sort((left, right) => left.localeCompare(right));
  }

  private async readSkillDocument(name: string): Promise<{ frontmatter: SkillFrontmatter; body: string }> {
    const skillPath = resolve(this.skillsRoot, name, 'SKILL.md');
    const rawSkill = await this.readCached(skillPath);
    return this.parseMarkdown(rawSkill);
  }

  private async readCached(path: string): Promise<string> {
    if (this.cache.has(path)) {
      return this.cache.get(path)!;
    }

    const content = await readFile(path, 'utf8');
    this.cache.set(path, content);
    return content;
  }

  private parseMarkdown(content: string): {
    frontmatter: SkillFrontmatter;
    body: string;
  } {
    if (!content.startsWith('---\n')) {
      throw new Error('skill frontmatter missing');
    }

    const end = content.indexOf('\n---\n', 4);
    if (end === -1) {
      throw new Error('skill frontmatter not closed');
    }

    const rawFrontmatter = content.slice(4, end);
    const body = content.slice(end + 5).trim();
    const lines = rawFrontmatter.split('\n');
    const frontmatter: SkillFrontmatter = {
      name: '',
      display_name: '',
      description: undefined,
      keywords: [],
      references: {},
    };
    let currentSection: 'keywords' | 'references' | null = null;
    let currentReference: string | null = null;

    for (const line of lines) {
      if (line.startsWith('name: ')) {
        frontmatter.name = this.cleanScalar(line.slice('name: '.length));
        currentSection = null;
        continue;
      }

      if (line.startsWith('display_name: ')) {
        frontmatter.display_name = this.cleanScalar(line.slice('display_name: '.length));
        currentSection = null;
        continue;
      }

      if (line.startsWith('description: ')) {
        frontmatter.description = this.cleanScalar(line.slice('description: '.length));
        currentSection = null;
        continue;
      }

      if (line.trim() === 'keywords:') {
        currentSection = 'keywords';
        currentReference = null;
        continue;
      }

      if (line.trim() === 'references:') {
        currentSection = 'references';
        currentReference = null;
        continue;
      }

      if (currentSection === 'keywords' && line.trim().startsWith('- ')) {
        frontmatter.keywords.push(this.cleanScalar(line.trim().slice(2)));
        continue;
      }

      if (currentSection === 'references' && /^\s{2}[A-Za-z0-9_/-]+:\s*$/.test(line)) {
        currentReference = line.trim().replace(/:$/, '');
        frontmatter.references[currentReference] = {};
        continue;
      }

      if (
        currentSection === 'references' &&
        currentReference &&
        line.trim().startsWith('keywords:')
      ) {
        const values = this.parseInlineArray(line.split('keywords:')[1] ?? '');
        frontmatter.references[currentReference].keywords = values;
        continue;
      }

      if (
        currentSection === 'references' &&
        currentReference &&
        line.trim().startsWith('description:')
      ) {
        frontmatter.references[currentReference].description = this.cleanScalar(
          line.split('description:')[1] ?? '',
        );
      }
    }

    if (!frontmatter.name) {
      throw new Error('invalid skill frontmatter');
    }

    frontmatter.display_name ||= frontmatter.name;

    return {
      frontmatter,
      body,
    };
  }

  private parseInlineArray(value: string): string[] {
    return value
      .replace(/^\s*\[/, '')
      .replace(/\]\s*$/, '')
      .split(',')
      .map((item) => this.cleanScalar(item))
      .filter(Boolean);
  }

  private cleanScalar(value: string): string {
    return value.trim().replace(/^['"]/, '').replace(/['"]$/, '');
  }

  private limitText(value: string, maxLength: number): string {
    return value.length <= maxLength ? value : `${value.slice(0, maxLength)}\n...`;
  }

  private isNotFoundError(error: unknown): error is NodeJS.ErrnoException {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
  }
}
