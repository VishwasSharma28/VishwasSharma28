# Deployment guide

Nothing here has been pushed or enabled for you. Do these steps yourself, in order.

## 1. Review and commit

```bash
git checkout -b interactive-profile
git add -A
git commit -m "Interactive profile: 3D ASCII hero, contribution constellation, workflows"
git push -u origin interactive-profile
```

Open a pull request and merge it into `main` when you're happy. The old README is
preserved in git history.

## 2. Enable GitHub Pages

Repository → **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## 3. Allow the bot to commit

Repository → **Settings → Actions → General → Workflow permissions →
Read and write permissions**. (The workflow also declares `contents: write`.)

## 4. Run the constellation workflow once

**Actions → constellation → Run workflow.** It replaces the two placeholder SVGs in
`assets/` with real data and writes `data/*.json`. It then runs daily at 03:17 UTC and
commits only when the output changed. The `pages` workflow rebuilds the site after each run.

Run **pages** once manually too if it hasn't started on its own.

Your site will be at `https://vishwassharma28.github.io/vishwassharma28/`. If your repo
name differs, update `site` in `profile.config.json` and the links in `README.md`.

## Optional: private contributions

The built-in `GITHUB_TOKEN` sees public activity. To include private contributions, make a
fine-grained or classic PAT with `read:user`, store it as the repository secret
`PROFILE_TOKEN`, and the workflow picks it up automatically. Nothing is hard-coded.

## Local development

```bash
cd site
npm ci
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build → site/dist
```

Real data (needs Node 22.18+):

```bash
GITHUB_TOKEN=ghp_xxx node scripts/generate.mjs
```

`node scripts/generate.mjs --fixture --out /tmp/demo` renders **synthetic** data for testing;
it refuses to write into the repository.

## Customising

- Identity, featured repos, URLs: `profile.config.json`
- Artwork: replace `site/src/art/portrait.txt` (same ` .:-=+*#%@` ramp), then re-run the
  preview capture so `assets/hero.gif` and `assets/hero.png` match.
- Palette: CSS variables at the top of `site/src/styles/main.css`.

## Platform limits

GitHub READMEs can't run JavaScript, WebGL or iframes. The README therefore shows a
pre-rendered GIF linking to the live site, and the constellation as a static SVG
(with a CSS twinkle that respects reduced motion). Hover tooltips and the year selector
exist only on the site.
