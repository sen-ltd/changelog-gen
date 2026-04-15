// Shell out to `git` and parse the output. No runtime deps.
//
// Strategy: `git log --pretty=format:<tokens>` with a NUL record terminator
// so that multi-line commit bodies don't break record boundaries. Between
// fields we use a rare ASCII control char (\x1f, "unit separator") which is
// unlikely to appear in commit messages.

import { spawn } from 'node:child_process';
import type { RawCommit } from './parser.js';

const FIELD_SEP = '\x1f'; // ASCII 31, "unit separator"
const RECORD_SEP = '\x1e'; // ASCII 30, "record separator"

// Tokens: full hash, short hash, author name, subject, body.
// See `git help log` "PRETTY FORMATS" — these are a small DSL over the commit
// object. We pick portable tokens (no % modifiers that vary across git
// versions <2.20).
const PRETTY_FORMAT =
  `%H${FIELD_SEP}%h${FIELD_SEP}%an${FIELD_SEP}%s${FIELD_SEP}%b${RECORD_SEP}`;

export interface GitLogOptions {
  cwd: string;
  since: string | null; // resolved rev, or null for "from beginning"
  until: string; // e.g. "HEAD"
}

export interface GitLogResult {
  commits: RawCommit[];
}

export class GitError extends Error {
  constructor(
    message: string,
    public readonly exitCode: number | null,
  ) {
    super(message);
    this.name = 'GitError';
  }
}

export async function runGitLog(opts: GitLogOptions): Promise<GitLogResult> {
  const range = opts.since ? `${opts.since}..${opts.until}` : opts.until;
  const args = [
    'log',
    `--pretty=format:${PRETTY_FORMAT}`,
    // Don't let pager or color codes leak into stdout.
    '--no-color',
    range,
  ];
  const stdout = await run('git', args, opts.cwd);
  return { commits: parseLog(stdout) };
}

export async function resolveLatestTag(cwd: string): Promise<string | null> {
  try {
    const out = await run('git', ['describe', '--tags', '--abbrev=0'], cwd);
    const tag = out.trim();
    return tag.length > 0 ? tag : null;
  } catch {
    return null;
  }
}

export async function revExists(cwd: string, rev: string): Promise<boolean> {
  try {
    await run('git', ['rev-parse', '--verify', rev], cwd);
    return true;
  } catch {
    return false;
  }
}

export function parseLog(stdout: string): RawCommit[] {
  // Trim trailing separator(s) so we don't emit an empty final record.
  const trimmed = stdout.replace(new RegExp(`${RECORD_SEP}\\n?$`), '');
  if (trimmed.length === 0) return [];
  // Records are RECORD_SEP + optional "\n" (git appends a newline after the
  // format string for each commit).
  const records = trimmed.split(new RegExp(`${RECORD_SEP}\\n?`));
  const out: RawCommit[] = [];
  for (const r of records) {
    if (r.length === 0) continue;
    const parts = r.split(FIELD_SEP);
    if (parts.length < 5) {
      // Malformed — skip defensively.
      continue;
    }
    out.push({
      hash: parts[0]!,
      shortHash: parts[1]!,
      author: parts[2]!,
      subject: parts[3]!,
      body: parts[4]!,
    });
  }
  return out;
}

function run(cmd: string, args: string[], cwd: string): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_PAGER: 'cat', PAGER: 'cat' },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      reject(new GitError(`failed to spawn git: ${err.message}`, null));
    });
    child.on('close', (code) => {
      if (code === 0) resolvePromise(stdout);
      else
        reject(
          new GitError(
            `git ${args.join(' ')} exited ${code}: ${stderr.trim()}`,
            code,
          ),
        );
    });
  });
}
