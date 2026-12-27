# Bhakti Gallery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A gallery where listed emails sign in and browse, view and play the media of the Drive folder "Bhakti Archive BG (Public)".

**Architecture:** Next.js app on Vercel. The server lists Drive with a read-only service account and checks every ID against the Public folder; browsers take media straight from Google. A Google Sheet is the email list; Upstash Redis holds sign-in tokens and the last good copy of the list.

**Tech Stack:** Next.js 16.5 (App Router, TypeScript), Better Auth 1.7 (Google + magic link), `@googleapis/drive` 28, `@googleapis/sheets`, `@upstash/redis`, Resend 6, Vitest 5, npm, Node 24+.

**Spec:** `docs/superpowers/specs/2026-12-27-bhakti-gallery-design.md`

## Global Constraints

- Public folder `11UtL96J_VNquozEXiqGXbsvCG5dSN-QY`; shared drive `0ADoepFM5yEXtUk9PVA`. Nothing outside the Public folder is listed or served.
- No video or audio bytes through our server. No upload, edit, delete, download button, search or comments.
- Drive and Sheets scopes are read-only.
- A removed email loses access within 5 minutes. Listings are cached 15 minutes.
- UI text is Bulgarian, `lang="bg"`, `robots: noindex`, usable on a 375 px screen.
- Secrets: 1Password vault `Agents`, items `bhakti-gallery.<service>`; `.env.op` holds `op://` references only.
- Tests use fakes for Drive, Sheets, Redis and Resend; no network.

**Change from the spec:** Better Auth replaces Auth.js. Auth.js is now maintained by the Better Auth team for security fixes only, and its version 5 never left beta.

## Review Focus

1. An email in the Sheet with capitals or stray spaces: the person gets in. (Task 2)
2. A hand-typed ID or shortcut pointing outside the Public folder: 404, no name revealed. (Task 4)
3. The Sheet cannot be read: the last good list applies. A Sheet read as empty: nobody gets in. (Task 2)
4. A sign-in link already used (mail scanners open links): a Bulgarian page offering a new link, not an error. (Task 3)
5. A folder with thousands of files (some hold over 10,000): paged, no timeout. (Task 4)

## Files

```
scripts/player-test/{pick_samples.py,index.html}   throwaway player test
src/lib/env.ts            env reading
src/lib/kv.ts             KV interface, Upstash and in-memory
src/lib/allowlist.ts      Sheet -> set of emails, cache, fallback
src/lib/auth.ts           Better Auth config
src/lib/member.ts         session + allowlist gate
src/lib/drive/{types,client,library}.ts            Drive listing and checks
src/app/{signin,denied}/  public pages
src/app/(gallery)/{layout,page}.tsx, f/[id], v/[id], a/[id]
src/components/{MediaGrid,PhotoViewer,AudioPlayer}.tsx
tests/*.test.ts
```

---

### Task 1: Test the players on real files (gate)

**Files:** Create `scripts/player-test/pick_samples.py`, `scripts/player-test/index.html`, `docs/player-test-results.md`

**Interfaces:** Produces the table of what plays where, which Tasks 5 and 6 read.

- [ ] **Step 1:** `pick_samples.py` loads `~/.claude/bin/gdrive` as a module for `api()`, walks the Public folder, and writes `samples.json` (git-ignored): one file each of MP4, AVI, MPEG, TS, MOV, MP3, M4A, WAV, AAC, OGG, plus one audio over 100 MB, two more MP3 from one folder, and three photos (JPEG, TIFF, NEF) if present.
- [ ] **Step 2:** `index.html` shows: an iframe `https://drive.google.com/file/d/<id>/preview` per video; an `<audio controls>` per audio file with `src=https://drive.usercontent.google.com/download?id=<id>&export=download&confirm=t`, printing the element's `error.code` if it fails; play-next on `ended` for the three MP3; `<img>` of `https://drive.google.com/thumbnail?id=<id>&sz=w400` and `w2048`.
- [ ] **Step 3:** Run `python3 scripts/player-test/pick_samples.py`, copy the folder to `mini:~/claude-jobs/bhakti-gallery/`, serve with `python3 -m http.server 8765 --bind 100.83.75.9`.
- [ ] **Step 4:** Claude checks desktop Chrome (load and seek). Victor checks Safari on iPhone, signed in to Google and in a private tab, including play-next with the screen locked, at `http://100.83.75.9:8765`.
- [ ] **Step 5:** Record pass/fail per format and device in `docs/player-test-results.md`; stop the server; commit.

**Gate:** if `<audio>` with the direct link fails in any tested browser, stop and ask Victor before Task 6. A video format that fails gets the "Open in Drive" link.

### Task 2: Scaffold and the email list

**Files:** Create the Next.js app at the repo root, `src/lib/env.ts`, `src/lib/kv.ts`, `src/lib/allowlist.ts`, `tests/allowlist.test.ts`, `.env.op.example`

**Interfaces:**
- `interface KV { get(k): Promise<string|null>; set(k, v, ttlSeconds?): Promise<void>; delete(k): Promise<void>; getAndDelete(k): Promise<string|null>; increment(k, ttlSeconds): Promise<number> }`, with `memoryKV(): KV` and `upstashKV(): KV`
- `createAllowlist(o: { readRows: () => Promise<string[]>; kv: KV; now?: () => number }): { isAllowed(email: string): Promise<boolean> }`

- [ ] **Step 1:** `npx create-next-app@16 . --ts --app --src-dir --eslint --no-tailwind --use-npm` (keep `docs/`, `.claude/`, `CLAUDE.md`); add Vitest and `"test": "vitest run"`.
- [ ] **Step 2:** Failing tests:

```ts
it('matches ignoring case and spaces', ...)        // rows ['  Ivan@ABV.bg '] -> isAllowed('ivan@abv.bg') true
it('ignores header and blank rows', ...)           // rows ['email','', 'a@b.bg'] -> 'email' false
it('rereads after 5 minutes', ...)                 // row removed, now +301_000 -> false
it('does not reread before 5 minutes', ...)        // readRows called once
it('uses the stored copy when the read fails', ...) // second instance, readRows throws -> true
it('lets nobody in with no copy', ...)             // readRows throws, empty kv -> false
it('an empty sheet locks everyone out', ...)       // readRows [] replaces the stored copy -> false
```

- [ ] **Step 3:** `npm test` fails; implement. A row counts if it contains `@`. Stored copy key `allowlist:v1`, no TTL. `readRows` for production reads column A of the first tab of `ALLOWLIST_SHEET_ID`.
- [ ] **Step 4:** `npm test` passes. Commit.

### Task 3: Sign-in

**Files:** Create `src/lib/auth.ts`, `src/lib/member.ts`, `src/app/api/auth/[...all]/route.ts`, `src/app/signin/page.tsx`, `src/app/denied/page.tsx`, `tests/auth.test.ts`

**Interfaces:**
- Consumes `KV`, `createAllowlist`.
- `makeAuth(o: { kv: KV; isAllowed(email: string): Promise<boolean>; sendLink(email: string, url: string): Promise<void> })`
- `requireMember(): Promise<{ email: string }>` redirects to `/signin` without a session and to `/denied` when the email is unverified or not listed. Every gallery page calls it.

- [ ] **Step 1:** Failing tests:

```ts
it('sends a link to a listed email', ...)          // sendLink called once
it('sends nothing to an unlisted one, same reply')  // sendLink not called, response body identical
it('a link works on a second instance sharing kv')  // makeAuth twice, verify on the other -> session cookie
it('a link works once', ...)                        // second verify -> redirect to /signin?error=link
it('requireMember rejects a removed email with a live session') // -> redirect /denied
it('requireMember rejects an unverified Google email')
```

- [ ] **Step 2:** Run, see them fail; implement with no database: `secondaryStorage` = the KV, `verification: { storeInDatabase: false, storeIdentifier: 'hashed' }`, magic link plugin (expiry 15 min, `storeToken: 'hashed'`), Google provider, session 30 days. If the second-instance test cannot pass without a database, stop and report.
- [ ] **Step 3:** Mail through Resend from `Бхакти архив <archive@kalpataru.eu>`, subject `Вход в Бхакти архив`. Sign-in page: button `Вход с Google`, field and button `Изпрати ми връзка за вход`, after sending `Ако имейлът е в списъка, ще получите връзка.` Used link: `Връзката вече е използвана или е изтекла. Поискайте нова.` Denied page: `Този имейл няма достъп. Пишете на администратора на архива.`
- [ ] **Step 4:** `npm test` passes. Commit.

### Task 4: Drive library

**Files:** Create `src/lib/drive/{types,client,library}.ts`, `tests/library.test.ts`

**Interfaces:**
- `type Kind = 'folder'|'photo'|'video'|'audio'`
- `type Item = { id: string; name: string; kind: Kind; mimeType: string; size?: number; openInDrive: boolean }`
- `interface DriveApi { get(id): Promise<RawFile|null>; list(folderId: string, pageToken?: string): Promise<{ files: RawFile[]; nextPageToken?: string }> }`
- `createLibrary(api: DriveApi, rootId: string)` returning `listFolder(id, page?): Promise<{ folder: {id,name}; crumbs: {id,name}[]; items: Item[]; next?: string } | null>`, `getItem(id): Promise<Item | null>`, `siblings(id): Promise<Item[]>` (same kind, same folder, in order)

- [ ] **Step 1:** Failing tests:

```ts
it('returns null for an id outside the root', ...)        // also for a missing id
it('returns null for a parent cycle', ...)
it('follows a shortcut whose target is inside the root')
it('drops a shortcut whose target is outside')
it('keeps only folders and media', ...)                   // pdf, zip, psd, cdr, doc dropped
it('orders folders first, then natural order', ...)       // 'Лекция 2' before 'Лекция 10'
it('marks wma and realaudio openInDrive')
it('pages a large folder', ...)                           // 1,200 files -> first page 200 items and next
```

- [ ] **Step 2:** Run, see them fail; implement. Kinds come from the MIME prefix; `audio/*` includes `application/ogg`; `video/x-ms-wma` is audio. Hidden images: `image/x-coreldraw`, `image/x-photoshop`, `image/x-corelphotopaint`. Drive query: `'<id>' in parents and trashed=false`, `orderBy: 'folder,name_natural'`, `pageSize: 200`, `supportsAllDrives`, `includeItemsFromAllDrives`. Cache `get` and `list` for 15 minutes. Video formats that failed Task 1 set `openInDrive`.
- [ ] **Step 3:** `client.ts` implements `DriveApi` from `GOOGLE_SA_EMAIL` and `GOOGLE_SA_PRIVATE_KEY`, scope `drive.readonly`.
- [ ] **Step 4:** `npm test` passes. Commit.

### Task 5: Folder and photo pages

**Files:** Create `src/app/(gallery)/layout.tsx`, `src/app/(gallery)/page.tsx`, `src/app/(gallery)/f/[id]/page.tsx`, `src/components/{MediaGrid,PhotoViewer}.tsx`, `tests/pages.test.ts`

**Interfaces:**
- Consumes `requireMember`, `createLibrary`, `Item`.
- `thumbUrl(id: string, width: number): string` in `src/lib/drive/types.ts`
- Routes: `/` is the root folder, `/f/<id>?page=<token>`; video links go to `/v/<id>`, audio to `/a/<id>`.

- [ ] **Step 1:** Failing tests: `thumbUrl('x',400) === 'https://drive.google.com/thumbnail?id=x&sz=w400'`; the folder page calls `requireMember` before the library; an unknown ID renders `notFound()`.
- [ ] **Step 2:** Run, see them fail; implement. Breadcrumbs, folder list, photo grid at `w400`, full-screen viewer at `w2048` with arrows, swipe and Esc; `Още` link for the next page; `openInDrive` items link to `https://drive.google.com/file/d/<id>/view` with `Отвори в Drive`; empty folder `Тук още няма файлове.`
- [ ] **Step 3:** `npm test` and `npm run build` pass. Commit.

### Task 6: Video and audio players

**Files:** Create `src/app/(gallery)/v/[id]/page.tsx`, `src/app/(gallery)/a/[id]/page.tsx`, `src/components/AudioPlayer.tsx`, `tests/player.test.ts`

**Interfaces:**
- Consumes `library.getItem`, `library.siblings`.
- `audioUrl(id: string): string` (the URL form that passed Task 1); `nextTrack(ids: string[], current: string): string | null`

- [ ] **Step 1:** Failing tests: `nextTrack(['a','b'],'a') === 'b'`, last returns `null`; a video ID on `/a/` renders `notFound()`.
- [ ] **Step 2:** Run, see them fail; implement. Video page: 16:9 iframe of `/preview` with `allow="autoplay; fullscreen"`. Audio page: one `<audio>` element whose `src` changes on `ended` (so a locked phone keeps playing), track list, previous/next, Media Session title and handlers; on error show `Отвори в Drive`.
- [ ] **Step 3:** `npm test` and `npm run build` pass. Commit.

### Task 7: Accounts, deploy, real check

**Files:** Create `.env.op`, `scripts/vercel-env-sync.sh`, `README.md`

Claude does these in Chrome and the terminal; each creation is confirmed with Victor first.

- [ ] **Step 1:** Google Cloud project `bhakti-gallery` (victor@kalpataru.eu): enable Drive and Sheets APIs; service account and key; OAuth web client with redirect `https://<app>.vercel.app/api/auth/callback/google`; consent screen published. If the organisation blocks service-account keys, report.
- [ ] **Step 2:** Sheet `Bhakti Gallery — достъп` in the shared drive's Admin folder `1IqCSEIbz5ogSE8iawb73bkvFHMZpWd4f`, never inside Public, which anyone with the link can read (Victor, 2026-12-27), column A `email`. Add the service account as viewer of the Sheet and of the Public folder only (`pa drive share`).
- [ ] **Step 3:** Vercel project linked to the repo; Upstash Redis through Vercel's integration; secrets in 1Password; sync script (dry run by default, `--apply` with Victor's OK). Env: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_SA_EMAIL`, `GOOGLE_SA_PRIVATE_KEY`, `ALLOWLIST_SHEET_ID`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `RESEND_API_KEY`.
- [ ] **Step 4:** Deploy. Check: the service account lists the Public folder and gets nothing for the Private folder ID `1zJZ2I0ydq8xfIaA6UOJ-EWI2vy7nFVXJ`; a signed-out visitor is redirected from `/f/<id>`.
- [ ] **Step 5:** Victor signs in with Google and with an emailed link, on phone and desktop. README, commit, push.
