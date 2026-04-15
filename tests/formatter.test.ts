import { describe, expect, it } from 'vitest';
import { parseCommit, type RawCommit } from '../src/parser.js';
import { group } from '../src/grouper.js';
import { format } from '../src/formatter.js';

function r(subject: string, body = '', shortHash = 'abc1234'): RawCommit {
  return {
    hash: shortHash + '0'.repeat(33),
    shortHash,
    author: 'alice',
    subject,
    body,
  };
}

const FMT_OPTS = {
  includeAuthors: false,
  groupByScope: false,
  since: 'v1.0.0',
  until: 'HEAD',
};

describe('formatter', () => {
  it('emits markdown with the expected section headers', () => {
    const commits = [
      parseCommit(r('feat: add greeting', '', 'aaa1111')),
      parseCommit(r('fix: avoid crash', '', 'bbb2222')),
    ];
    const md = format(group(commits), 'markdown', FMT_OPTS);
    expect(md).toContain('## Changelog');
    expect(md).toContain('### Features');
    expect(md).toContain('### Bug Fixes');
    expect(md).toContain('- add greeting (aaa1111)');
    expect(md).toContain('- avoid crash (bbb2222)');
  });

  it('omits missing sections entirely', () => {
    const md = format(
      group([parseCommit(r('feat: only'))]),
      'markdown',
      FMT_OPTS,
    );
    expect(md).not.toContain('Bug Fixes');
    expect(md).not.toContain('Performance');
  });

  it('markdown includes author when requested', () => {
    const md = format(
      group([parseCommit(r('feat: x'))]),
      'markdown',
      { ...FMT_OPTS, includeAuthors: true },
    );
    expect(md).toContain('(@alice)');
  });

  it('json output has the right shape', () => {
    const commits = [parseCommit(r('feat(api): add', '', 'deadbee'))];
    const jsonStr = format(group(commits), 'json', FMT_OPTS);
    const parsed = JSON.parse(jsonStr);
    expect(parsed.range).toEqual({ since: 'v1.0.0', until: 'HEAD' });
    expect(parsed.sections).toHaveLength(1);
    expect(parsed.sections[0].id).toBe('features');
    expect(parsed.sections[0].commits[0]).toMatchObject({
      shortHash: 'deadbee',
      type: 'feat',
      scope: 'api',
      description: 'add',
      breaking: false,
    });
  });

  it('plain output uses ASCII section underlines', () => {
    const plain = format(
      group([parseCommit(r('feat: a'))]),
      'plain',
      FMT_OPTS,
    );
    expect(plain).toContain('Features\n========');
    expect(plain).toContain('* a [abc1234]');
  });

  it('markdown Breaking Changes section shows breaking description', () => {
    const commits = [
      parseCommit(
        r(
          'feat: new auth',
          'BREAKING CHANGE: session cookies removed\n',
          'brk1111',
        ),
      ),
    ];
    const md = format(group(commits), 'markdown', FMT_OPTS);
    expect(md).toContain('### Breaking Changes');
    expect(md).toContain('session cookies removed (brk1111)');
  });

  it('group-by-scope nests lines under scope bullets', () => {
    const commits = [
      parseCommit(r('feat(api): a', '', 'a1')),
      parseCommit(r('feat(api): b', '', 'a2')),
      parseCommit(r('feat(ui): c', '', 'a3')),
    ];
    const md = format(
      group(commits, { groupByScope: true }),
      'markdown',
      { ...FMT_OPTS, groupByScope: true },
    );
    expect(md).toContain('- **api**');
    expect(md).toContain('- **ui**');
  });

  it('empty sections produce a placeholder markdown doc', () => {
    const md = format([], 'markdown', FMT_OPTS);
    expect(md).toContain('_No notable changes._');
  });
});
