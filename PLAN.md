# AI Chat TOC — v1.9.4 Implementation Plan

> **This is the current implementation checklist** (replaces the superseded v1.9.0 research plan —
> the old content is preserved in git history: `git show 528ad23:PLAN.md`).
>
> **Status: Steps 1–4 IMPLEMENTED & LIVE-VERIFIED (2026-11-30).** All code is in `src/`
> (uncommitted), `node --check` clean, dev build in `dist/`. Verification results are at the
> bottom of this file. Remaining: Step 5 (test harness migration) and Step 6 (polish), then the
> release procedure (version bump + README, which needs explicit user permission for git ops).
> Discovery details: [`FINDINGS.md`](FINDINGS.md) § "v1.9.4 pre-implementation verification".
> Research background: three competitor repos were analyzed 2026-11-30 (clones and
> per-repo findings listed at the bottom of this file; adopted vs. not-adopted decisions are in
> "Explicitly NOT adopted" below).

## Environment (for live verification)

- Browser: Edge + **browse MCP** (namespace `tools.browse.*`, connected; use `group: "v194-probe"`
  background tabs). The old chrome-devtools MCP namespace is GONE from the catalog — do not call it.
- `browse.eval` supports `world: "main"` (page world — needed for `history.pushState`/`replaceState`,
  `fetch('/backend-api/...')` with credentials, token from `/api/auth/session`). Default world is
  isolated (DOM only).
- ⚠️ `browse.console` capture misses content-script logs (main-world only) — verify extension
  behavior via DOM state, not console.
- Unpacked dev build id `geoljgcmnlgpgblfcpageafgklffdpfk` (load `dist/chrome_test`, run `dev.ps1`
  after edits); STORE build `ciclciocehhjmkknjhnpaaligmffmpcb` must stay toggled OFF while testing.
- Repro chat: `/c/6ac3fe4f-502c-83ee-a083-47b230970721` — 265 API nodes (34 user / 131 assistant /
  99 tool), TOC "Branch · Audit Evidence Engine".
  - Oldest target: user msg `75977115-f65a-4d22-badb-28d048d6836a` (pos 1) — was the
    25s-pagination-hold case.
  - Mid-turn anchor: user msg `4e3a8a6a-83a2-4047-8826-2f587c2eebdd` (pos 107) — turn contains the
    pos-130 assistant answer "I've updated your document..." (46k px tall turn).
- User account: **Free/Plus only** → workspace escalation ships as defensive-only code.

## Live-verified facts (2026-11-30, current ChatGPT UI)

1. **Native `?message=<uuid>` routing WORKS**:
   `history.pushState/replaceState(null,'',?message=<uuid>)` +
   `window.dispatchEvent(new PopStateEvent('popstate',{state:null}))` → ChatGPT's own router
   materializes the containing turn **for ANY node id** (user prompt or assistant answer — it
   resolves the containing turn) and lazy-loads ALL pages itself (scrollHeight 10.7k → 106k px in
   seconds; our pagination hold needed ~25s for the same).
2. **Turn-anchor landing model**: every TOC row's `turnId` == its turn's `data-turn-key` == the
   turn-anchor user-message uuid. Verified: jumping to `4e3a8a6a...` (turn at pos 107) mounted the
   turn AND its inside assistant answer. So the native jump always uses
   `msg.turnId || msg.messageId`.
3. **Both `pushState` and `replaceState` trigger the router** (probe used replaceState + popstate
   successfully) → use `replaceState` to avoid back-button history pollution. ChatGPT also seems to
   normalize the param away after settling; clean it defensively ourselves.
4. **404-as-auth confirmed live**: `GET /backend-api/conversation/<no-access-id>` →
   `404 { detail: { code: "conversation_inaccessible", can_retry: false, message: "You don't have
   access..." } }`. Our C3 currently treats this as "candidate failed" → pagination, instead of
   refreshing the token.
5. **`accounts/check` shape**: `GET /backend-api/accounts/check/v4-2023-04-27` (credentials only,
   no Bearer needed) → `{ accounts: { <id>: { account: { ..., account_id, ... }, features,
   entitlement, ... } }, account_ordering: [<id>...] }`.
6. **`num_turns=100` is ALREADY in our C3** (`src/virtual.js` `fetchPaginatedMessages`, qs
   `?num_turns=100&include_has_versions=true&before=<cursor>`, MAX_PAGES=5, page_info cursor,
   id-dedup) — do NOT re-implement.
7. **SPA safety for query-only URL changes**: `ConversationIdentity.checkAndEmit` emits on ANY href
   change but the id is `/c/<id>`-extracted only; StoreManager's reset callback guards
   `newId !== currentConvId` → store survives. **BUT `main.js` line ~833 router callback fires on
   every href change**: it clears TOC rows immediately and `Virtual.destroy()` + re-init ~300ms
   later — destroy invalidates the nav generation, which would abort an in-flight native jump.
   **MUST gate this callback on actual conversation-id change** (track last newId, early-return
   when unchanged).

## Build order

### Step 1 — C3 fetcher hardening (`src/virtual.js`, all isolated edits)

- a. `fetchWithTimeout` (~line 1965): deadline must cover **body consumption**, not just headers.
  Keep the caller interface (`ok`/`status`/`json()`): after `fetch` resolves, race `res.json()`
  against a second deadline; on expiry abort + `res.body.cancel()`, return
  `{ ok:false, status:0, timedOut:true, json: async() => { throw } }`. (The exact code was drafted
  and reverted — rewrite from this spec.)
- b. Add `API_FETCH_INIT = { redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' }`
  — spread into **backend-api** call options only (NOT `/api/auth/session`).
- c. Add auth classification:
  `AUTH_ERROR_CODES = new Set(['conversation_inaccessible','account_deactivated','unauthorized','invalid_token','token_expired'])`;
  `isAuthFailure(status, json)` → true on 401/403; on 404 only when `json.detail.code` (or
  `error_code`/`code`) is in the set or the message matches
  `/log ?in|sign ?in|unauthori[sz]ed|not authenticated/i`. **Never** escalate on a plain
  missing-conversation 404 (`conversation_not_found`).
- d. Restructure the `/c/` candidate loop in `fetchConversation` (~lines 2150–2250): parse `json`
  right after fetch (needed for classification), then: `isAuthFailure` → refresh token ONCE
  (`refreshed` flag) and retry same URL; still failing → workspace escalation ONCE (`escalated`
  flag): `resolveAccountIds()` → retry with `ChatGPT-Account-Id: <id>` header per account (bounded,
  defensive for Free/Plus); plain `!res.ok` → next candidate as today.
- e. `resolveAccountIds()`: fetch accounts/check (credentials only), map `Object.keys(accounts)` →
  `accounts[k].account.account_id` (fallback: the key), memoize.
- f. Tiered timeouts: session 10s (unchanged); conversation mapping + pagination pages **30s**
  (`CONVERSATION_TIMEOUT_MS`) — mega-chat mappings are big.
- g. `fetchPaginatedMessages`: add API_FETCH_INIT + 30s timeout + isAuthFailure→refresh-token-once
  handling on the first page.

### Step 2 — Native `?message=` jump strategy (`src/virtual.js` `performVirtualJump` ~line 1248 + `src/main.js` ~line 833)

- a. In `performVirtualJump`, insert as a new step **before the ratio jump** (after the fast path):
  only when `container` is a ChatGPT new-UI thread, we're on the SAME `/c/<id>` (never `/share/`,
  never bare `/`), and `msg.turnId || msg.messageId` exists.
- b. Mechanism:
  `const u = new URL(location.href); u.searchParams.set('message', <uuid>); history.replaceState(null, '', u); window.dispatchEvent(new PopStateEvent('popstate', { state: null }));`
- c. Verification with a **stability window** (luna-toc's success criterion): poll `findEl(msg)`
  (turn-key match — NOT one-frame); success = the turn element stays connected and stationary for
  ~3 consecutive checks ~120–150ms apart (position drift ≤ ~4px). Budget 15s. If not mounted in
  time → **fall through to the existing ratio jump / pagination hold** (they remain the safety net —
  this is what luna-toc lacks).
- d. Respect `stillActive()` / `cancelled` on every poll (existing tokens).
- e. After success, clean the URL param defensively:
  `history.replaceState(null, '', plainPath)` **without** dispatching popstate (avoid re-triggering
  the router), guarded to the same conversation.
- f. **Gate the `main.js` router callback** (line ~833): track the last conversation id in the
  handler and early-return when `newId` is unchanged — otherwise the query-only URL change tears
  down `Virtual` mid-jump (and pointlessly rebuilds the TOC on other query-param changes). This
  gating is REQUIRED before the native jump can work.
- g. Cancel events (pointerdown/wheel/key) keep working — no change.
- h. After it lands, add the AGENTS.md invariant: native permalink routing + query-only URL changes
  must never tear down Virtual (update invariant 8 area).

### Step 3 — Hold-loop pulse + anti-oscillation caps (`src/virtual.js`)

- a. Boundary pulse in the §3.5 pagination hold: when a pin round has `grew === false`, do a
  ONE-SHOT pulse before counting `boundaryStuck`: displace ~32px (`S.setLogical(container, 32)`),
  wait a frame, re-pin `setLogical(container, 0)`, wait a frame. Reason (luna-toc): a zero-delta
  write at a clamped boundary emits no scroll event / IntersectionObserver recalculation in
  Chromium — the pulse forces it. Never pulse per tick.
- b. Directional sweep caps: `MAX_UNPRODUCTIVE_STEPS = 8` (no window-signature change toward the
  target), `MAX_DIRECTION_FLIPS = 4` (direction reversals) → break to the give-up diagnostics when
  exceeded.

### Step 4 — Verify each step live before moving on (implement → verify → next)

- `node --check` all touched files → `dev.ps1` → reload unpacked extension + chat tab.
- In the repro chat (fresh load): click the OLDEST TOC row → expect **seconds via native routing**
  (vs ~25s hold); click a mid row + the NEWEST row; re-click cancel still works; scan button +
  scan-stop still work; switch chats and back (no leaks, no stale rows).
- Watch for: no double-jumps (native → hold must not run when native succeeded), no TOC teardown
  flicker on query-only changes (main.js gating), Firefox build still fine (MV2 — `history`/
  `PopStateEvent` are standard APIs, no MAIN-world needed).

### Step 5 (separate, after navigation) — test harness migration ✅ CODE DONE 2026-11-30

- ✅ c1-prompt-bars **removed** (ChatGPT deleted the prompt-bar UI; production C1 was removed in
  v1.9.2) — deleted from `src/test/strategies/` and both dev manifests.
- ✅ c3-backend-api — header refreshed (API always-on since v1.9.3, v1.9.4 auth ladder documented),
  dead legacy-DOM id fallback removed; URL extraction stays URL-only like production.
- ✅ c4-fiber-nav — start points migrated to `.thread-scroll-container` / `[data-turn-key]`;
  marked EXPERIMENTAL PROBE ONLY.
- ✅ c6-dom-store — rewritten for the new UI: `window.TOC.dom.activeTurns()` scoping,
  `[data-turn-key]` / unit-msg-id extraction, scroll metrics via `window.TOC.scroll` logical axis
  (`logical/maxTop/isReverse`), generic role-attribute fallback kept for other platforms.
- ✅ c7-scroll-scan — ALL scrolling routed through `window.TOC.scroll.setLogical/getLogical/maxTop`
  with re-aiming (scrollHeight/maxTop move as pages lazy-load mid-sweep); capture via
  `activeTurns()`; raw-scrollTop fallback kept for non-ChatGPT platforms.
- ✅ NEW c8-native-jump — end-to-end probe of the production Navigator: picks the OLDEST store
  record, calls `Navigator.navigateTo()`, verifies the landing (connected + in viewport) and URL
  cleanliness. Runs in the extension's isolated world (same world as `window.TOC`).
- ✅ Harness/index help text updated; manifests list c3/c4/c6/c7/c8.
- ⏳ Functional verification pending: the harness runs in the extension's console context —
  run `window.__TOC_TEST__.runAll()` once on the repro chat (context dropdown → the extension's
  content-script world).

### Step 6 polish (later, optional)

- Fixed-overlay target highlight (immune to React node swaps — luna-toc pattern).
- Scan progress UX: "N/M reached" + amber "Incomplete" state + hidden-tab budget (exporter pattern).
- Selector contract probes (alert when a selector/endpoint dies — luna-toc pattern).

### Outstanding verification debts (pre-v1.9.4, not blocking Steps 1–3)

- **Transform-morph acceptance check**: the v1.9.3 collapse/expand rewrite (opacity + `transform: scale()`) is implemented, but actual smoothness on the user's long-prompt chats (long assistant content, Show Answers) was never re-tested — that remains the final acceptance check for the animation work.

## v1.9.4 live verification results (2026-11-30, Steps 1–4) ✅

All tests ran in Edge via the browse MCP against the repro chat
`/c/6ac3fe4f-502c-83ee-a083-47b230970721` (13 TOC rows, 265 API nodes), real trusted clicks
(`browse.click`) unless noted.

| Test | Result |
|---|---|
| Oldest row (`75977115…`, pos 1 — the old ~25s case) | **2.5–3.1 s** across 4 runs (3 builds of the code); router lazy-loaded ALL pages itself (scrollHeight 10.7k → 106.6k px) |
| Mid row (`4e3a8a6a…`, pos 107) | 819 ms — fast path (pages already mounted, no native dispatch needed) |
| Newest row | 758 ms |
| URL hygiene | `?message=` set ~0.5 s after click, scrubbed on success — final URL clean (no param, no residue hash) |
| TOC integrity during jumps | rows intact throughout → main.js conversation-id gating works; no double-jump (elapsed ≈ native phase only) |
| Landing position | start-aligned for the tall turn (rectTop ≈ −42 px), as designed |
| Scan start / scan-stop | footer `Scanning... 13 found` → click again → toast **"Scan stopped"**, footer restored |
| Chat switch A→B→A | rows swap to the new chat's rows both ways; no stale/leaked rows |
| Early-load click (real click ~2 s after load) | ✅ 3.07 s — native works in the boot window |
| Re-click cancel | jump stops cleanly (cancel machinery untouched by v1.9.4) |

### Discovery during verification: router-boot swallow window

A permalink dispatched within **~2 s of a SPA load** lands before ChatGPT's router finishes
booting and is swallowed entirely (URL keeps `?message=`, thread never remounts, no fallback
arming — C3 also hasn't merged yet in that window). Fix shipped in `nativeStability`:
static-window-signature detection → **one re-dispatch at ~3 s** → early native-phase exit at
~8 s → URL scrub + fall-through to the (by-then C3-armed) scroll strategies.

### Pre-existing (NOT a v1.9.4 regression — do not fix unless it bites)

- Clicking in the exact store-reset moment right after load (~sub-second) hits `navigateTo`'s
  `!msg` path → silent no-op. Same code path existed in v1.9.3; real users effectively can't
  reach it (verified: real click at ~2 s works).
- Synthetic `.click()` from an automation world produced inconsistent early-load results that
  real clicks do not — always verify navigation with trusted clicks.

## Explicitly NOT adopted (final — do not revisit without new evidence)

- Passive page-capture MAIN-world bridge (deferred — high architectural cost; value shrunk after
  native routing verified)
- React-fiber virtualizer introspection as load-bearing (fragile — both repos that built it shipped
  it disabled/demoted; needs MAIN-world, conflicts with Firefox MV2)
- `matchMedia` width spoofing (invasive host-layout fake)
- 1000-page eager backfills (keep bounded pagination)
- 429/Retry-After/Cloudflare handling "from the repos" — ABSENT in all three researched repos;
  original work only if needed later
- fetch/XHR interception from the isolated world (impossible — worlds are isolated; only MAIN-world
  page hooks can)

## Research sources (clones, for follow-up reads)

- GPT-Conversation-Toolkit: `C:\Users\Harsh\AppData\Local\Temp\opencode\gct-research`
  (passive-capture idea, MutationObserver wait, boundary nudge, index-calibration)
- luna-toc: `C:\Users\Harsh\AppData\Local\Temp\opencode\luna-toc-research`
  (native `?message=` routing, boundary pulse, stability window, anti-oscillation caps, contract
  probes)
- chatgpt-chat-exporter: `C:\Users\Harsh\AppData\Local\Temp\opencode\exporter-research`
  (404-as-auth, ChatGPT-Account-Id escalation, body-covering timeout, fetch hardening)
