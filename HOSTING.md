# Hosting a copy

For the person running the site. Read the notice in the [README](README.md) first: publishing what you build means
publishing the publisher's pictures, and that is your own decision and responsibility.

The site is two free Cloudflare Pages projects, so the game data never goes through GitHub:

| Project | What it has | How it gets there |
| --- | --- | --- |
| the page | `viewer/` and `site/` | GitHub, on every push to `main` |
| the data | scrambled pictures and lists | from your computer, after a build |

Every upload of the data gets an address of its own that never changes. `site/hosted.json` names the one the page uses, so
page and data always fit together, and going back is one line.

## Once

1. Make a key, and give it to the page's project. It stays out of git, and the page's own server hands it out.

   ```bash
   node site/host.mjs key
   ```

   ```bash
   npx wrangler@4 pages secret put ATLAS_KEY --project-name <page project> < custom/key.json
   ```

2. Make the data project.

   ```bash
   npx wrangler@4 pages project create <data project> --production-branch main
   ```

3. In Cloudflare, make an API token that can only edit Pages (**Account, Cloudflare Pages, Edit**). In the repository's
   settings on GitHub, under **Secrets and variables, Actions**, add it:
   - secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`
   - variables: `PAGES_PROJECT` (the page project's name) and `DEPLOY` with the value `on`

## After a build

```bash
node site/host.mjs data work/data
```

```bash
npx wrangler@4 pages deploy work/data --project-name <data project> --branch main
```

Put the address it prints (with its own letters and numbers in front, and `/` at the end) into `site/hosted.json` as
`data`, commit and push. GitHub does the rest.

The scrambling, robots.txt and bot blocking put off bulk copying. They don't make it impossible: whatever a browser can
show, someone determined can save.
