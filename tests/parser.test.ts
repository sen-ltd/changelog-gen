import { describe, expect, it } from 'vitest';
import { parseCommit, parseCommits, type RawCommit } from '../src/parser.js';

function raw(subject: string, body = '', over: Partial<RawCommit> = {}): RawCommit {
  return {
    hash: 'deadbeefcafebabe',
    shortHash: 'deadbee',
    author: 'alice',
    subject,
    body,
    ...over,
  };
}

describe('parser', () => {
  it('parses a plain feat commit', () => {
    const p = parseCommit(raw('feat: add greeting'));
    expect(p.type).toBe('feat');
    expect(p.scope).toBeNull();
    expect(p.description).toBe('add greeting');
    expect(p.breaking).toBe(false);
  });

  it('parses a scoped fix commit', () => {
    const p = parseCommit(raw('fix(parser): handle empty input'));
    expect(p.type).toBe('fix');
    expect(p.scope).toBe('parser');
    expect(p.description).toBe('handle empty input');
  });

  it('treats feat! as breaking', () => {
    const p = parseCommit(raw('feat!: overhaul API'));
    expect(p.breaking).toBe(true);
    expect(p.breakingDescription).toBe('overhaul API');
    expect(p.type).toBe('feat');
  });

  it('treats BREAKING CHANGE body footer as breaking', () => {
    const p = parseCommit(
      raw(
        'feat: new auth',
        'Now uses JWT.\n\nBREAKING CHANGE: sessions are no longer supported\n',
      ),
    );
    expect(p.breaking).toBe(true);
    expect(p.breakingDescription).toBe('sessions are no longer supported');
  });

  it('collects issue refs from Closes/Fixes footers', () => {
    const p = parseCommit(
      raw('fix: avoid crash', 'Closes #42\nFixes #7\n'),
    );
    expect(p.refs).toEqual(['#42', '#7']);
  });

  it('deduplicates refs and normalizes GH-N to #N', () => {
    const p = parseCommit(
      raw('fix: x', 'closes GH-10 and fixes #10'),
    );
    expect(p.refs).toEqual(['#10']);
  });

  it('falls back to "other" for non-conventional subjects', () => {
    const p = parseCommit(raw('Initial commit'));
    expect(p.type).toBe('other');
    expect(p.description).toBe('Initial commit');
    expect(p.breaking).toBe(false);
  });

  it('maps unknown type prefix to other but keeps description', () => {
    const p = parseCommit(raw('wip: half done'));
    expect(p.type).toBe('other');
  });

  it('parseCommits maps over a list', () => {
    const out = parseCommits([
      raw('feat: a'),
      raw('fix: b'),
      raw('docs: c'),
    ]);
    expect(out.map((c) => c.type)).toEqual(['feat', 'fix', 'docs']);
  });
});
