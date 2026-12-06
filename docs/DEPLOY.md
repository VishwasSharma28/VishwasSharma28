# Deployment guide

## Merge to `main`

The Pages workflow deploys when site, generator, profile, data or asset changes reach `main`. The daily `contribution-data` workflow runs at 03:17 UTC and can also be started with **Actions → contribution-data → Run workflow**. After it commits updated GitHub data, a successful workflow run starts a Pages build directly; this does not depend on a `GITHUB_TOKEN` push event.

## Enable GitHub Pages

Open **Repository → Settings → Pages → Build and deployment → Source** and select **GitHub Actions**. The workflow builds this Vite project with the `/VishwasSharma28/` base path and publishes it to:

<https://vishwassharma28.github.io/VishwasSharma28/>

## Add the profile data token

Create a GitHub personal access token that can read your user profile and contribution data (a classic PAT with `read:user` is sufficient for the requested profile data). Then open **Repository → Settings → Secrets and variables → Actions → Repository secrets → New repository secret**:

- Name: `PROFILE_TOKEN`
- Secret: paste the token value

Save it and run **Actions → contribution-data → Run workflow** once. The workflow fails with setup instructions if this secret is missing; it never substitutes fixture values. Repository descriptions and language metadata use the run's standard `GITHUB_TOKEN`.

The workflow writes normalized contribution JSON, a zero-filled terrain dataset, calendar and stats SVGs, then commits only changed generated files. It never writes fixture output to the repository.

## Local development

```sh
cd site
npm ci
npm run dev
npm run typecheck
npm run build
```

The generator can exercise its fixture path only when explicitly directed to an external output directory:

```sh
node scripts/generate.mjs --fixture --out /tmp/profile-preview
```
