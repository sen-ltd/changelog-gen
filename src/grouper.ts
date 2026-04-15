// Section assignment + optional scope grouping. Pure functions.

import type { CommitType, ParsedCommit } from './parser.js';

export type SectionId =
  | 'breaking'
  | 'features'
  | 'fixes'
  | 'performance'
  | 'documentation'
  | 'other';

export interface Section {
  id: SectionId;
  title: string;
  commits: ParsedCommit[];
  // Only populated when --group-by-scope is requested. Otherwise empty.
  byScope: Map<string, ParsedCommit[]>;
}

export interface GroupOptions {
  groupByScope: boolean;
}

const SECTION_ORDER: SectionId[] = [
  'breaking',
  'features',
  'fixes',
  'performance',
  'documentation',
  'other',
];

const SECTION_TITLES: Record<SectionId, string> = {
  breaking: 'Breaking Changes',
  features: 'Features',
  fixes: 'Bug Fixes',
  performance: 'Performance',
  documentation: 'Documentation',
  other: 'Other',
};

// Non-breaking commit types map directly to sections. Breaking commits go to
// the breaking section regardless of type (they're duplicated intentionally
// into their "native" section too — see group()).
const TYPE_TO_SECTION: Partial<Record<CommitType, SectionId>> = {
  feat: 'features',
  fix: 'fixes',
  perf: 'performance',
  docs: 'documentation',
};

// Types that are deliberately dropped from the changelog entirely. A
// maintainer alias'ing this to `npm run changelog` does not want to scroll
// past 40 lines of `chore: bump version` and `ci: fix matrix`.
const DROPPED_TYPES: ReadonlySet<CommitType> = new Set<CommitType>([
  'chore',
  'ci',
  'build',
  'style',
  'test',
  'refactor',
]);

export function group(
  commits: ParsedCommit[],
  opts: GroupOptions = { groupByScope: false },
): Section[] {
  const buckets: Record<SectionId, ParsedCommit[]> = {
    breaking: [],
    features: [],
    fixes: [],
    performance: [],
    documentation: [],
    other: [],
  };

  for (const c of commits) {
    if (c.breaking) {
      buckets.breaking.push(c);
      // Also surface in the native type section so a reader scanning
      // "Features" still sees the new feature (the breaking section is
      // prose-heavy by convention).
      const native = TYPE_TO_SECTION[c.type];
      if (native) buckets[native].push(c);
      continue;
    }
    if (DROPPED_TYPES.has(c.type)) continue;
    const section = TYPE_TO_SECTION[c.type] ?? 'other';
    if (c.type === 'revert') {
      buckets.other.push(c);
      continue;
    }
    buckets[section].push(c);
  }

  const sections: Section[] = [];
  for (const id of SECTION_ORDER) {
    const list = buckets[id];
    if (list.length === 0) continue;
    sections.push({
      id,
      title: SECTION_TITLES[id],
      commits: list,
      byScope: opts.groupByScope ? indexByScope(list) : new Map(),
    });
  }
  return sections;
}

function indexByScope(commits: ParsedCommit[]): Map<string, ParsedCommit[]> {
  const out = new Map<string, ParsedCommit[]>();
  for (const c of commits) {
    const key = c.scope ?? '_';
    const list = out.get(key);
    if (list) list.push(c);
    else out.set(key, [c]);
  }
  // Stable scope order: alphabetical, with "_" (no scope) last.
  return new Map(
    [...out.entries()].sort(([a], [b]) => {
      if (a === '_' && b !== '_') return 1;
      if (b === '_' && a !== '_') return -1;
      return a.localeCompare(b);
    }),
  );
}
