#!/usr/bin/env node
import { HELP, parseArgs, type CliOptions } from './cli.js';
import { GitError, resolveLatestTag, revExists, runGitLog } from './gitlog.js';
import { parseCommits } from './parser.js';
import { group } from './grouper.js';
import { format } from './formatter.js';

const VERSION = '0.1.0';

export async function main(argv: string[]): Promise<number> {
  let opts: CliOptions;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    process.stderr.write(`changelog-gen: ${(e as Error).message}\n`);
    return 2;
  }
  if (opts.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (opts.version) {
    process.stdout.write(`changelog-gen ${VERSION}\n`);
    return 0;
  }

  let since = opts.since;
  if (since === null) {
    // Default: most recent tag. If no tags exist, fall through to null which
    // means "from the beginning of history".
    since = await resolveLatestTag(opts.cwd);
  }

  // Validate the range before shelling out to `git log` so the error is
  // readable instead of a raw git complaint.
  if (since !== null) {
    const ok = await revExists(opts.cwd, since);
    if (!ok) {
      process.stderr.write(
        `changelog-gen: --since "${since}" is not a valid git revision\n`,
      );
      return 1;
    }
  }
  const untilOk = await revExists(opts.cwd, opts.until);
  if (!untilOk) {
    process.stderr.write(
      `changelog-gen: --until "${opts.until}" is not a valid git revision\n`,
    );
    return 1;
  }

  let raws;
  try {
    const result = await runGitLog({
      cwd: opts.cwd,
      since,
      until: opts.until,
    });
    raws = result.commits;
  } catch (e) {
    if (e instanceof GitError) {
      process.stderr.write(`changelog-gen: ${e.message}\n`);
      return 1;
    }
    throw e;
  }

  if (raws.length === 0 && opts.failOnNone) {
    process.stderr.write(
      `changelog-gen: no commits found in range ${since ?? '<root>'}..${opts.until}\n`,
    );
    return 1;
  }

  const parsed = parseCommits(raws);
  const sections = group(parsed, { groupByScope: opts.groupByScope });
  const output = format(sections, opts.format, {
    includeAuthors: opts.includeAuthors,
    groupByScope: opts.groupByScope,
    since,
    until: opts.until,
  });
  process.stdout.write(output);
  if (!output.endsWith('\n')) process.stdout.write('\n');
  return 0;
}

const isEntry = process.argv[1] && /main\.(ts|js)$/.test(process.argv[1]);
if (isEntry) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((e) => {
      process.stderr.write(`changelog-gen: ${(e as Error).stack ?? e}\n`);
      process.exit(2);
    });
}
