// Argument parsing — no external deps.

import type { Format } from './formatter.js';

export interface CliOptions {
  since: string | null;
  until: string;
  format: Format;
  groupByScope: boolean;
  includeAuthors: boolean;
  failOnNone: boolean;
  cwd: string;
  help: boolean;
  version: boolean;
}

export const HELP = `changelog-gen — conventional commits → CHANGELOG.md fragment.

USAGE
  changelog-gen [options]

OPTIONS
  --since <tag|rev>      start of range (default: most recent tag, or first commit)
  --until <tag|rev>      end of range (default: HEAD)
  --format <fmt>         markdown | json | plain (default: markdown)
  --group-by-scope       nest commits by scope within each section
  --include-authors      append "(@author)" to each line
  --fail-on-none         exit 1 if no commits found in the range
  --cwd <path>           run inside this git repo (default: process.cwd())
  -h, --help             print this help
  -v, --version          print version

EXIT CODES
  0  success
  1  git/range error, or no-commits-with-fail-on-none
  2  bad args
`;

export function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    since: null,
    until: 'HEAD',
    format: 'markdown',
    groupByScope: false,
    includeAuthors: false,
    failOnNone: false,
    cwd: process.cwd(),
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    switch (a) {
      case '-h':
      case '--help':
        opts.help = true;
        break;
      case '-v':
      case '--version':
        opts.version = true;
        break;
      case '--since': {
        const v = argv[++i];
        if (!v) throw new Error('--since requires a value');
        opts.since = v;
        break;
      }
      case '--until': {
        const v = argv[++i];
        if (!v) throw new Error('--until requires a value');
        opts.until = v;
        break;
      }
      case '--format': {
        const v = argv[++i];
        if (v !== 'markdown' && v !== 'json' && v !== 'plain') {
          throw new Error(`invalid --format "${v}" (markdown|json|plain)`);
        }
        opts.format = v;
        break;
      }
      case '--group-by-scope':
        opts.groupByScope = true;
        break;
      case '--include-authors':
        opts.includeAuthors = true;
        break;
      case '--fail-on-none':
        opts.failOnNone = true;
        break;
      case '--cwd': {
        const v = argv[++i];
        if (!v) throw new Error('--cwd requires a path');
        opts.cwd = v;
        break;
      }
      default:
        throw new Error(`unknown option "${a}"`);
    }
  }

  return opts;
}
