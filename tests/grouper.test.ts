import { describe, expect, it } from 'vitest';
import { parseCommit, type RawCommit } from '../src/parser.js';
import { group } from '../src/grouper.js';

function r(subject: string, body = ''): RawCommit {
  return {
    hash: 'h'.repeat(40),
    shortHash: 'abcdefa',
    author: 'alice',
    subject,
    body,
  };
}

describe('grouper', () => {
  it('maps commit types to correct sections', () => {
    const commits = [
      parseCommit(r('feat: a')),
      parseCommit(r('fix: b')),
      parseCommit(r('perf: c')),
      parseCommit(r('docs: d')),
    ];
    const sections = group(commits);
    expect(sections.map((s) => s.id)).toEqual([
      'features',
      'fixes',
      'performance',
      'documentation',
    ]);
  });

  it('skips empty sections', () => {
    const sections = group([parseCommit(r('feat: only'))]);
    expect(sections.map((s) => s.id)).toEqual(['features']);
  });

  it('drops chore/ci/build/style/test/refactor by default', () => {
    const commits = [
      parseCommit(r('chore: bump')),
      parseCommit(r('ci: fix matrix')),
      parseCommit(r('style: format')),
      parseCommit(r('test: add cases')),
      parseCommit(r('build: upgrade')),
      parseCommit(r('refactor: tidy')),
    ];
    expect(group(commits)).toEqual([]);
  });

  it('places breaking commits in the breaking section and also their native section', () => {
    const commits = [parseCommit(r('feat!: rewrite'))];
    const sections = group(commits);
    const ids = sections.map((s) => s.id);
    expect(ids).toContain('breaking');
    expect(ids).toContain('features');
  });

  it('group-by-scope produces byScope map', () => {
    const commits = [
      parseCommit(r('feat(api): add')),
      parseCommit(r('feat(ui): button')),
      parseCommit(r('feat: no scope')),
    ];
    const sections = group(commits, { groupByScope: true });
    const feat = sections.find((s) => s.id === 'features')!;
    expect([...feat.byScope.keys()]).toEqual(['api', 'ui', '_']);
  });

  it('unknown "revert" goes to other', () => {
    const sections = group([parseCommit(r('revert: undo'))]);
    expect(sections[0]!.id).toBe('other');
  });

  it('non-conventional subjects bucket into other', () => {
    const sections = group([parseCommit(r('Initial import'))]);
    expect(sections[0]!.id).toBe('other');
  });
});
