// Output formatters: markdown, json, plain. Pure functions.

import type { ParsedCommit } from './parser.js';
import type { Section } from './grouper.js';

export type Format = 'markdown' | 'json' | 'plain';

export interface FormatOptions {
  includeAuthors: boolean;
  groupByScope: boolean;
  since: string | null;
  until: string;
}

export function format(
  sections: Section[],
  fmt: Format,
  opts: FormatOptions,
): string {
  switch (fmt) {
    case 'markdown':
      return formatMarkdown(sections, opts);
    case 'json':
      return formatJson(sections, opts);
    case 'plain':
      return formatPlain(sections, opts);
  }
}

function formatMarkdown(sections: Section[], opts: FormatOptions): string {
  if (sections.length === 0) {
    return '## Changelog\n\n_No notable changes._\n';
  }
  const out: string[] = ['## Changelog\n'];
  for (const section of sections) {
    out.push(`### ${section.title}\n`);

    if (section.id === 'breaking') {
      for (const c of section.commits) {
        out.push(breakingLine(c, opts));
      }
      out.push('');
      continue;
    }

    if (opts.groupByScope && section.byScope.size > 0) {
      for (const [scope, list] of section.byScope) {
        if (scope === '_') {
          for (const c of list) out.push(commitLine(c, opts));
        } else {
          out.push(`- **${scope}**`);
          for (const c of list) out.push('  ' + commitLine(c, opts));
        }
      }
    } else {
      for (const c of section.commits) out.push(commitLine(c, opts));
    }
    out.push('');
  }
  return out.join('\n').replace(/\n+$/, '\n');
}

function commitLine(c: ParsedCommit, opts: FormatOptions): string {
  const scope = c.scope ? `**${c.scope}:** ` : '';
  const refs = c.refs.length > 0 ? ' (' + c.refs.join(', ') + ')' : '';
  const author = opts.includeAuthors ? ` (@${c.author})` : '';
  return `- ${scope}${c.description} (${c.shortHash})${refs}${author}`;
}

function breakingLine(c: ParsedCommit, opts: FormatOptions): string {
  const desc = c.breakingDescription ?? c.description;
  const scope = c.scope ? `**${c.scope}:** ` : '';
  const author = opts.includeAuthors ? ` (@${c.author})` : '';
  return `- ${scope}${desc} (${c.shortHash})${author}`;
}

function formatJson(sections: Section[], opts: FormatOptions): string {
  const payload = {
    range: { since: opts.since, until: opts.until },
    sections: sections.map((s) => ({
      id: s.id,
      title: s.title,
      commits: s.commits.map((c) => ({
        hash: c.hash,
        shortHash: c.shortHash,
        author: c.author,
        type: c.type,
        scope: c.scope,
        description: c.description,
        breaking: c.breaking,
        breakingDescription: c.breakingDescription,
        refs: c.refs,
      })),
    })),
  };
  return JSON.stringify(payload, null, 2) + '\n';
}

function formatPlain(sections: Section[], opts: FormatOptions): string {
  if (sections.length === 0) return 'No notable changes.\n';
  const out: string[] = [];
  for (const section of sections) {
    out.push(section.title);
    out.push('='.repeat(section.title.length));
    for (const c of section.commits) {
      const scope = c.scope ? `${c.scope}: ` : '';
      const refs = c.refs.length > 0 ? ' (' + c.refs.join(', ') + ')' : '';
      const author = opts.includeAuthors ? ` (@${c.author})` : '';
      const desc =
        section.id === 'breaking'
          ? (c.breakingDescription ?? c.description)
          : c.description;
      out.push(`  * ${scope}${desc} [${c.shortHash}]${refs}${author}`);
    }
    out.push('');
  }
  return out.join('\n');
}
