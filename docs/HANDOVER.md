# Handover: Slavomir Slavov leads development (from 2026-12-27)

Read with `docs/DEVELOPMENT.md`. Keep this file current: it is the next session's starting point.

## State
Live and working: Google and emailed-link sign-in by permission sheet, folder browsing, photo viewer,
Drive's video player, audio player with play-next, type filter. Merges to `main` deploy.

## Do first
1. Confirm a merge of yours reaches the live site (GitHub shows the Vercel check on the commit).
2. Play audio on the live site, desktop and iPhone including locked screen. Never confirmed signed in.
3. Test the emailed sign-in link end to end. Never confirmed.
4. Let the app start without `RESEND_API_KEY` outside production (`getAuth` in `src/lib/auth.ts`
   requires it today). Keep it required in production.

## Then
- Photo viewer: scroll lock does not work, silent to screen readers, focus returns to the first
  thumbnail, stops at the page end, no link back to page 1.
- Audio player: no auto-skip after two failures, no back-to-folder link.
- Shortcut folders do not play as one list.

## Later (second project)
A metadata catalogue of the material (speaker, date, place, event, topic, language) with search and
filters. See "Later, not in the first version" in the design spec. Design it before building.

## What needs Victor
You have the code, merging and the local values. You do not have these accounts:
- Vercel (live logs, environment variables, domains): a new or changed variable is added by him.
- Google Cloud project `bhakti-gallery-519015` (OAuth client, service account).
- Cloudflare DNS, Upstash, Resend.
Without logs, reproduce a live fault locally. If a change needs a new variable, add its name to
`.env.example`, say so in the pull request and ask him before merging.

## Working with Claude
- Tell it the goal in your own words; Bulgarian is fine.
- At the end of a session ask it to note decisions and open items in `.claude/memory/` and to update
  this file.
