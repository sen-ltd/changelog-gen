// Conventional commit parser — pure functions, no I/O.
//
// Grammar (subset of conventionalcommits.org v1.0.0):
//
//   header  ::= type ( "(" scope ")" )? "!"? ":" " " description
//   body    ::= free text (may include "BREAKING CHANGE: ..." footer)
//   footers ::= trailing lines like "Closes #123", "Fixes #456"
//
// We deliberately stay strict on the header: if it doesn't match, the commit
// is bucketed as "other" with the raw subject preserved.

export interface RawCommit {
  hash: string;
  shortHash: string;
  author: string;
  subject: string;
  body: string;
}

export type CommitType =
  | 'feat'
  | 'fix'
  | 'perf'
  | 'docs'
  | 'refactor'
  | 'test'
  | 'build'
  | 'ci'
  | 'chore'
  | 'style'
  | 'revert'
  | 'other';

export interface ParsedCommit {
  hash: string;
  shortHash: string;
  author: string;
  type: CommitType;
  scope: string | null;
  description: string;
  breaking: boolean;
  breakingDescription: string | null;
  refs: string[];
  rawSubject: string;
}

// type(scope)?!?: description
// Types are matched case-sensitively against the conventional set.
const HEADER_RE =
  /^(?<type>[a-zA-Z]+)(?:\((?<scope>[^)]+)\))?(?<bang>!)?: (?<desc>.+)$/;

const KNOWN_TYPES: ReadonlySet<string> = new Set([
  'feat',
  'fix',
  'perf',
  'docs',
  'refactor',
  'test',
  'build',
  'ci',
  'chore',
  'style',
  'revert',
]);

// Match "Closes #123", "Fixes GH-45", "Refs org/repo#7"
const REF_RE = /(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|ref[s]?)\s+([^\s,.]+#\d+|#\d+|GH-\d+)/gi;

// "BREAKING CHANGE: ..." or "BREAKING-CHANGE: ..." as a body/footer line.
const BREAKING_RE = /(?:^|\n)BREAKING[- ]CHANGE:\s*(.+?)(?:\n\n|$)/s;

export function parseCommit(raw: RawCommit): ParsedCommit {
  const m = HEADER_RE.exec(raw.subject);
  const refs = collectRefs(raw.subject + '\n' + raw.body);
  const breakingFromBody = BREAKING_RE.exec(raw.body);

  if (!m || !m.groups) {
    return {
      hash: raw.hash,
      shortHash: raw.shortHash,
      author: raw.author,
      type: 'other',
      scope: null,
      description: raw.subject,
      breaking: breakingFromBody !== null,
      breakingDescription: breakingFromBody ? breakingFromBody[1]!.trim() : null,
      refs,
      rawSubject: raw.subject,
    };
  }

  const typeRaw = m.groups['type']!;
  const scope = m.groups['scope'] ?? null;
  const bang = m.groups['bang'] === '!';
  const description = m.groups['desc']!.trim();

  const type: CommitType = KNOWN_TYPES.has(typeRaw)
    ? (typeRaw as CommitType)
    : 'other';

  const breaking = bang || breakingFromBody !== null;
  const breakingDescription = breakingFromBody
    ? breakingFromBody[1]!.trim()
    : bang
      ? description
      : null;

  return {
    hash: raw.hash,
    shortHash: raw.shortHash,
    author: raw.author,
    type,
    scope: scope ? scope.trim() : null,
    description,
    breaking,
    breakingDescription,
    refs,
    rawSubject: raw.subject,
  };
}

function collectRefs(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  REF_RE.lastIndex = 0;
  while ((m = REF_RE.exec(text)) !== null) {
    const ref = normalizeRef(m[1]!);
    if (!seen.has(ref)) {
      seen.add(ref);
      out.push(ref);
    }
  }
  return out;
}

function normalizeRef(ref: string): string {
  // "GH-42" -> "#42", "org/repo#7" kept, "#123" kept.
  if (/^GH-\d+$/i.test(ref)) return '#' + ref.slice(3);
  return ref;
}

export function parseCommits(raws: RawCommit[]): ParsedCommit[] {
  return raws.map(parseCommit);
}
