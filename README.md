# changelog-gen

Generate a `CHANGELOG.md` fragment from conventional commits in a git range.

`standard-version`, `semantic-release`, and `changesets` all do far more than
most projects need. They create tags, bump versions, publish to npm, open PRs,
and drag in a tree of dependencies to do it. Often all you actually want is:

> "Give me the markdown for everything between the last tag and HEAD so I can
> paste it into a GitHub release."

`changelog-gen` does exactly that and nothing else. It shells out to `git log`,
parses conventional commit headers, groups them into sections, and prints the
result. **Zero runtime npm dependencies** — the only thing it needs is the
`git` binary on `PATH`.

## Usage

```sh
# Everything since the most recent tag (default).
changelog-gen

# Explicit range.
changelog-gen --since v1.4.0 --until HEAD

# JSON for piping into further tooling.
changelog-gen --format json

# Plain text for email / chatops.
changelog-gen --format plain

# Nest commits under their scope within each section.
changelog-gen --group-by-scope

# Add "(@author)" to each line.
changelog-gen --include-authors

# Exit 1 if the range is empty (useful inside release scripts).
changelog-gen --fail-on-none
```

## Example output

Given commits:

```
feat: add greeting
fix(parser): handle empty input
feat!: change API
```

`changelog-gen` prints:

```markdown
## Changelog

### Breaking Changes

- change API (50cb9bd)

### Features

- change API (50cb9bd)
- add greeting (5e68b7e)

### Bug Fixes

- **parser:** handle empty input (30c5669)
```

Breaking commits are listed in **Breaking Changes** and also in their native
section so a reader scanning **Features** still sees the new feature.

## Sections

Only non-empty sections are emitted:

| Section            | Source                                                |
|--------------------|-------------------------------------------------------|
| Breaking Changes   | `type!: ...` or body footer `BREAKING CHANGE: ...`    |
| Features           | `feat:` / `feat(scope):`                              |
| Bug Fixes          | `fix:` / `fix(scope):`                                |
| Performance        | `perf:`                                               |
| Documentation      | `docs:`                                               |
| Other              | `revert:`, non-conventional subjects                  |

`chore`, `ci`, `build`, `style`, `test`, `refactor` are deliberately dropped —
they're real commit types, but they're not what a release reader wants to scan.

## Docker

```sh
docker build -t changelog-gen .
docker run --rm -v "$PWD":/work -w /work changelog-gen --since v1.4.0
```

The runtime image is `node:20-alpine` with `git` installed — ~150 MB total.

## Install

```sh
git clone https://github.com/sen-ltd/changelog-gen
cd changelog-gen
npm install
npm run build
node dist/main.js --help
```

Or run it directly with `tsx`:

```sh
npm run dev -- --since v1.4.0
```

## Exit codes

| Code | Meaning                                                           |
|------|-------------------------------------------------------------------|
| 0    | success                                                           |
| 1    | git range error, or no commits found with `--fail-on-none`        |
| 2    | bad args                                                          |

## Non-goals

- **No version bump.** `changelog-gen` does not read or write `package.json`.
- **No tag creation.** Tag when you're ready, in whatever way your release
  process prefers.
- **No publish.** This tool writes to stdout. Pipe it wherever you need.
- **No Co-Authored-By footer parsing.** Authors come from the commit author,
  not from trailers.

If you want all of those, use `semantic-release`. This tool is for people who
already know what they want and just want the markdown.

## License

MIT

<!-- sen-publish:links -->
## Links

- 📝 記事: https://sen.ltd/portfolio/articles/changelog-gen/
- 📝 dev.to: https://dev.to/sendotltd/git-log-pretty-is-a-tiny-dsl-building-a-zero-dep-changelog-generator-def
<!-- /sen-publish:links -->
