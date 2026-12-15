# talks

[![GitHub Sponsors](https://img.shields.io/badge/sponsor-30363D?style=for-the-badge&logo=GitHub-Sponsors&logoColor=#EA4AAA)](https://github.com/sponsors/aliir74)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/aliir74)

Ali Irani's talks, deployed at [talks.aliirani.com](https://talks.aliirani.com).

Each deck is its own [Slidev](https://sli.dev) project under `decks/<slug>/`. A top-level `build.sh` builds every deck with `--base /<slug>/` and stitches them into a single `dist/` with a landing page at `/`.

## Layout

```
talks/
├── decks/
│   ├── second-brain/   # OVOU Spotlight talk
│   └── ...             # add more here
├── build.sh            # builds all decks → dist/
└── package.json        # root scripts
```

## Develop a deck

```bash
cd decks/<slug>
pnpm install
pnpm dev
```

## Build everything

```bash
pnpm build           # runs build.sh
open dist/index.html # landing page
```

## Add a new talk

1. Create `decks/<new-slug>/` with a slidev project (`pnpm create slidev` works)
2. Make sure `slides.md` has a `title:` in frontmatter — that's what shows on the landing page
3. Run `pnpm build` to verify
4. Commit and push — Vercel rebuilds automatically

### Static HTML decks

A deck can also be one self-contained `index.html` with no `package.json`. `build.sh` copies the folder as is and takes the landing-page title from `<title>`. Add `og:` meta tags and an `og-image.png` to the folder for link previews.

## Support This Project

If you find this project useful, consider supporting its development:

- Star this repo
- Report bugs and submit PRs
- [Sponsor on GitHub](https://github.com/sponsors/aliir74) or [Buy me a coffee](https://www.buymeacoffee.com/aliir74)
