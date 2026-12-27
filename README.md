# Bhakti Gallery

Live at https://albums.vaisnava.org (gallery.vaisnava.org redirects there; DNS: CNAMEs in Cloudflare, DNS only).

Photos, videos and audio from the shared drive's Public folder, for the emails listed in the sheet
"Bhakti Gallery — достъп" (shared drive, Admin folder, column A). Removal takes effect within 5 minutes.

- Local run: `op run --env-file=.env.op -- npm run dev` (Redis values come from Vercel's Upstash integration)
- Tests: `npm test`; build: `npm run build`
- Env to Vercel: `scripts/vercel-env-sync.sh` (dry run; `--apply` writes)
- Deploy: merge to `main`; Vercel builds it
- Contributing: `docs/DEVELOPMENT.md`, `docs/HANDOVER.md`
- Design: `docs/superpowers/specs/2026-12-27-bhakti-gallery-design.md`
