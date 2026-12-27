---
name: project-v1-launch
description: 2026-12-27 v1 went live; decisions and open items
metadata:
  type: project
---

2026-12-27: v1 live at albums.vaisnava.org (gallery.vaisnava.org redirects).

Decisions (Victor): one shared set for every member; Drive's own player for video; files stay
link-open; audio with play-next; Google or emailed-link sign-in; gallery before any metadata catalogue
(the catalogue is a later, second project). Audio is streamed through the site with the service
account because Google refused direct downloads with a public key.

**Why the Public folder is shared with the service account:** link access alone makes Drive omit
`parents` on `files.get`, and every folder answered 404.

Open:
- Untested: emailed link end to end, iPhone video and locked-screen play-next.
- Viewer: scroll lock ineffective, silent to screen readers, focus returns to first thumbnail,
  stops at page end, no link back to page 1.
- Player: no auto-skip after two failures, no back-to-folder link.
- Shortcut folders do not play as one list.
- Preview deployments cannot sign in (production `BETTER_AUTH_URL`) and share production Redis.

Same day, after launch:
- Added: photo/video/audio filter (hourly folder index), audio stream `/api/audio/<id>`, developer docs.
- Slavomir Slavov (GitHub `kripadham`, maintain) joins; on the permission sheet; his env values are
  item `bhakti-gallery.dev-env` in vault Agents, shared by Victor. He merges his own pull requests
(Victor, 2026-12-27: "He must be able to merge without me"). GitHub free plan: no branch protection.

Also open:
- Signed-in audio playback on the live site is unconfirmed, desktop and iPhone.
- Repo made public 2026-12-27 (Victor, told that the Public folder ID in it lets anyone with the code
  browse that folder). Vercel builds a public repo's commits from any author, so no paid seat or Action.

Wrap-up, 2026-12-27: development handed to Slavomir (`docs/HANDOVER.md` is the current to-do list).
Tried and dropped: deploying from GitHub Actions; the organization's billing blocked the run. Its token,
secret and 1Password item were removed.

Database, 2026-12-27 (Victor: "setup database for the project, so Slavi can use it"): Neon free via Vercel,
`bhakti-gallery-db`, production env only. Metadata goes there, not into a Sheet (`docs/METADATA.md`).
1Password: `bhakti-gallery.neon` (production), `bhakti-gallery.neon-dev` (database `bhakti_dev`, for Slavi).

Migrations (2026-12-27): `node-pg-migrate` (chosen over hand-written and Drizzle: plain SQL files, locking,
transaction), run by `vercel-build` in production only.
