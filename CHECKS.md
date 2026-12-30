# Repository checks

Use Node 26 and install ShellCheck. Run `bash .github/check.sh` from the repository root. The same command runs on pull requests and pushes to main. The first run downloads Chromium for Playwright.

| Check | Scope |
| --- | --- |
| ShellCheck | `build.sh` and the check script |
| Prettier | Static decks, `scripts/`, root JSON, workflow and check tooling |
| oxlint, no warnings allowed | `scripts/`, inline scripts of static decks and check tooling |
| `tsc --strict` with `checkJs`, 100% type coverage | The same files |
| Node tests, 100% lines, branches and functions | Every file in `scripts/`, run through the CLI |
| Build | All decks from their lockfiles into `dist/` with `build.sh` |
| Playwright on Chromium | `dist/`, served with the `vercel.json` redirects and rewrites |
| 100% statements, branches, functions and lines | Inline scripts of static decks |

The CLI tests run in `.checks/cli` with their own `links.json` and `vercel.json`. All tests stay offline: an unexpected external request or page error fails the browser tests, and `verify` runs against a local server.

Not covered: `slides.md` and `style.css` have no format or lint check, and Slidev decks have load and navigation tests but no coverage gate, because their script is generated. No tool here measures coverage of `build.sh`.

Keep handlers in measured scripts. Extraction rejects HTML event attributes, duplicate scripts, unsupported external code and suppression directives. Vercel analytics are supplied by the host.
