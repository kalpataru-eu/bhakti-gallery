# Developing Bhakti Gallery

Live: https://albums.vaisnava.org. Repo: kalpataru-eu/bhakti-gallery. Works on macOS, Linux and Windows.

## Setup

1. Git, Node 24 or newer, GitHub CLI (`gh auth login`).
2. `gh repo clone kalpataru-eu/bhakti-gallery`, then `npm ci`.
3. `npm test`, `npm run lint`, `npm run build`. None of these needs secrets.

## Running the app locally

Needs real Google and Redis access. `RESEND_API_KEY` is optional outside production; without it
an emailed link is written to `node_modules/.cache/signin-link.txt` instead. Copy `.env.example` to `.env.local`,
fill it with values Victor shares privately, then `npm run dev` and open http://localhost:3000
(already registered as a Google sign-in address). Your email must be in the `members` table
of your development database: `npm run db:migrate` makes it, and the first sign-in fills it from the old sheet.

To try it on a phone in the same network, set `DEV_HOST` to your computer's address and port, such as
`192.168.1.20:3000`. Sign in there with an emailed link, as Google knows only localhost. To install it as
an app, add `http://` and that address to `chrome://flags/#unsafely-treat-insecure-origin-as-secure`.

Without the values, work against the tests: they use a fake Drive and an in-memory store.

`.env.op` and `scripts/vercel-env-sync.sh` are Victor's 1Password tooling. You do not need them.

## Working rules

- Branch from `main`, open a pull request. **A merge to `main` deploys to production.**
  Contributors with write access merge their own pull requests after tests and a local check.
- Every pull request that changes the site raises `version` in `package.json` and `package-lock.json`
  (`npm version minor --no-git-tag-version`; `patch` for a fix). The profile menu shows it with the commit.
- Next.js here is newer than most training data: read `node_modules/next/dist/docs/` first (`AGENTS.md`).
- Access control is the point of the app: only the Public folder, only listed emails. Do not loosen
  the ancestry check in `src/lib/drive/library.ts` or the member checks.
- The repo is public. No secrets or personal data in git, ever.

## Where things are

- Design: `docs/superpowers/specs/2026-12-27-bhakti-gallery-design.md`
- Plan and history: `docs/superpowers/plans/2026-12-27-bhakti-gallery.md`
- State and open items: `.claude/memory/`
- Google Cloud project `bhakti-gallery-519015`; Vercel project `kalpataru/bhakti-gallery`;
  DNS for vaisnava.org in Cloudflare. Changes there go through Victor.
- What is next: `docs/HANDOVER.md`
- Metadata and database: `docs/METADATA.md`
