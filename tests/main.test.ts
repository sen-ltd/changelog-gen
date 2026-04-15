import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { main } from '../src/main.js';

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

function captureStdout(): { out: string[]; err: string[]; restore: () => void } {
  const out: string[] = [];
  const err: string[] = [];
  const origOut = process.stdout.write.bind(process.stdout);
  const origErr = process.stderr.write.bind(process.stderr);
  process.stdout.write = ((chunk: unknown) => {
    out.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: unknown) => {
    err.push(String(chunk));
    return true;
  }) as typeof process.stderr.write;
  return {
    out,
    err,
    restore: () => {
      process.stdout.write = origOut;
      process.stderr.write = origErr;
    },
  };
}

describe('main', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'cgmain-'));
    git(dir, 'init', '-b', 'main');
    git(dir, 'config', 'user.email', 'test@example.com');
    git(dir, 'config', 'user.name', 'Test');
    git(dir, 'config', 'commit.gpgsign', 'false');
    await writeFile(join(dir, 'a.txt'), 'a');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'feat: add greeting');
    await writeFile(join(dir, 'b.txt'), 'b');
    git(dir, 'add', '.');
    git(dir, 'commit', '-m', 'fix: handle empty input');
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('prints help with exit 0', async () => {
    const cap = captureStdout();
    try {
      const code = await main(['--help']);
      expect(code).toBe(0);
      expect(cap.out.join('')).toContain('USAGE');
    } finally {
      cap.restore();
    }
  });

  it('prints version with exit 0', async () => {
    const cap = captureStdout();
    try {
      const code = await main(['--version']);
      expect(code).toBe(0);
      expect(cap.out.join('')).toMatch(/changelog-gen \d+\.\d+\.\d+/);
    } finally {
      cap.restore();
    }
  });

  it('rejects unknown flags with exit 2', async () => {
    const cap = captureStdout();
    try {
      const code = await main(['--nope']);
      expect(code).toBe(2);
      expect(cap.err.join('')).toContain('unknown option');
    } finally {
      cap.restore();
    }
  });

  it('end-to-end: emits markdown for a real repo', async () => {
    const cap = captureStdout();
    try {
      const code = await main(['--cwd', dir]);
      expect(code).toBe(0);
      const stdout = cap.out.join('');
      expect(stdout).toContain('### Features');
      expect(stdout).toContain('### Bug Fixes');
      expect(stdout).toContain('add greeting');
    } finally {
      cap.restore();
    }
  });

  it('--fail-on-none returns exit 1 when range is empty', async () => {
    const cap = captureStdout();
    try {
      const code = await main(['--cwd', dir, '--since', 'HEAD', '--fail-on-none']);
      expect(code).toBe(1);
      expect(cap.err.join('')).toContain('no commits found');
    } finally {
      cap.restore();
    }
  });

  it('--since with unknown rev returns exit 1', async () => {
    const cap = captureStdout();
    try {
      const code = await main(['--cwd', dir, '--since', 'does-not-exist']);
      expect(code).toBe(1);
      expect(cap.err.join('')).toContain('not a valid git revision');
    } finally {
      cap.restore();
    }
  });

  it('--format json emits valid JSON', async () => {
    const cap = captureStdout();
    try {
      const code = await main(['--cwd', dir, '--format', 'json']);
      expect(code).toBe(0);
      const parsed = JSON.parse(cap.out.join(''));
      expect(Array.isArray(parsed.sections)).toBe(true);
      expect(parsed.sections.length).toBeGreaterThan(0);
    } finally {
      cap.restore();
    }
  });

  // Silence an unused-import warning from vi — kept in case future tests mock.
  it('vi is available', () => {
    expect(typeof vi).toBe('object');
  });
});
