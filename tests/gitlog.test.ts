import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  parseLog,
  resolveLatestTag,
  revExists,
  runGitLog,
} from '../src/gitlog.js';

function git(cwd: string, ...args: string[]): string {
  const r = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  });
  if (r.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  }
  return r.stdout;
}

describe('gitlog', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cglog-'));
    git(dir, 'init', '-b', 'main');
    git(dir, 'config', 'user.email', 'test@example.com');
    git(dir, 'config', 'user.name', 'Test');
    git(dir, 'config', 'commit.gpgsign', 'false');
    await writeFile(join(dir, 'a.txt'), 'a');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'feat: add greeting');
    await writeFile(join(dir, 'b.txt'), 'b');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'fix(parser): handle empty input');
    await writeFile(join(dir, 'c.txt'), 'c');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'feat!: change API');
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('runGitLog returns all commits with multi-field records', async () => {
    const r = await runGitLog({ cwd: dir, since: null, until: 'HEAD' });
    expect(r.commits).toHaveLength(3);
    const subjects = r.commits.map((c) => c.subject);
    expect(subjects).toContain('feat: add greeting');
    expect(subjects).toContain('fix(parser): handle empty input');
    expect(subjects).toContain('feat!: change API');
    // Each commit has a usable short hash.
    for (const c of r.commits) {
      expect(c.shortHash.length).toBeGreaterThanOrEqual(7);
      expect(c.hash.length).toBe(40);
    }
  });

  it('runGitLog honors --since range', async () => {
    const first = git(dir, 'rev-list', '--max-parents=0', 'HEAD').trim();
    const r = await runGitLog({ cwd: dir, since: first, until: 'HEAD' });
    // range first..HEAD excludes the first commit, so 2 remain.
    expect(r.commits).toHaveLength(2);
  });

  it('resolveLatestTag returns null when no tags exist', async () => {
    const tag = await resolveLatestTag(dir);
    expect(tag).toBeNull();
  });

  it('resolveLatestTag returns the most recent tag when tagged', async () => {
    git(dir, 'tag', 'v0.1.0');
    const tag = await resolveLatestTag(dir);
    expect(tag).toBe('v0.1.0');
  });

  it('revExists returns false for nonsense revs', async () => {
    expect(await revExists(dir, 'not-a-real-rev')).toBe(false);
    expect(await revExists(dir, 'HEAD')).toBe(true);
  });

  it('parseLog tolerates empty output', () => {
    expect(parseLog('')).toEqual([]);
  });
});
