# AGENTS.md — ChatGPT Outline for Firefox

This document combines fork development rules with the upstream architectural guidance.

## Fork development rules

Purpose: maintain a security-hardened Firefox-only build of AI Chat TOC for ChatGPT, preserving its useful navigation behavior and minimizing upstream divergence.

- Work only on the requested phase. Inspect relevant files and call sites; do not conduct a full repository review for every task. Make the smallest maintainable change that satisfies its acceptance criteria. No unrelated formatting, refactors, dependency upgrades or feature work.
- Preserve long-chat/virtualized navigation, outline search, headings, conversation switches, docked/floating UI and keyboard shortcuts, except for explicit privacy-mode tradeoffs. Reuse existing helpers and tests. Keep the upstream license and attribution.
- Prefer vanilla JS and existing tooling. Do not add runtime dependencies, large test frameworks, abstraction layers, or CI infrastructure without a concrete need. Use focused synthetic fixtures and built-in assertions where practical.
- No telemetry, remote executable code, new broad permissions, or transfers of conversation data outside the explicitly approved ChatGPT endpoints. Treat retrieved messages, DOM text and API responses as untrusted data.
- Persist allowlisted UI settings only; conversation text, identifiers, credentials and workspace state must remain in memory. Implement the storage restriction in its own phase. Never use real user data or credentials for tests, logs, fixtures, screenshots, reports or commits.
- This fork is public. Never access or copy my normal Firefox profile, authenticated session, cookies, tokens, private chats, or signing secrets. Do not make authenticated live API calls or operate my normal browser. I will perform live smoke tests myself.
- Keep existing Firefox build working. Other browser/platform source may remain for upstream compatibility, but is not a supported release target of this fork. Do not delete unrelated adapters unless required by the current phase.
- Before editing, identify relevant code and the minimal approach, then implement without waiting for approval unless blocked by a material security/functional tradeoff. Run relevant existing and focused new tests, syntax/build/package checks as appropriate. Do not claim live Firefox verification unless actually performed with an authorized test environment.
- Finish with a concise summary: files changed, security effect, commands and results, remaining limitations, and no more than a few manual smoke-test steps. If blocked, report it; do not expand scope or weaken the security requirement to get green tests.
- Do not commit, push, merge, sign, publish, install dependencies globally, or modify unrelated workflows unless the current task explicitly authorizes it. Never overwrite user changes.

---

## 1. Project Overview

Upstream **AI Chat TOC** injects a draggable, resizable Table of Contents sidebar into major AI chat platforms:

- **ChatGPT** (`chatgpt.com`)
- **Claude** (`claude.ai`)
- **Gemini** (`gemini.google.com`)
- **Perplexity** (`perplexity.ai`)
- **Grok** (`grok.com`)

### Fork packaging

- The fork packages Firefox Manifest V2 ([`manifests/firefox_manifest.json`](manifests/firefox_manifest.json)) and registers content scripts for ChatGPT.
- The upstream Chrome / Edge Manifest V3 ([`manifests/chrome_manifest.json`](manifests/chrome_manifest.json)) is retained for upstream compatibility.

---

## 2. Directory & Component Structure

```text
ChatGPT Outline for Firefox/
├── .github/workflows/
│   └── checks.yml             # Read-only syntax, build and archive checks
├── src/
│   ├── background.js          # Keyboard command forwarding
│   ├── main.js                # Router, platform configuration & lifecycle orchestration
│   ├── ui.js                  # TOC DOM construction, drag & resize, animations, events
│   ├── themes.js              # Theme manager, platform colors, settings persistence
│   ├── virtual.js             # ChatGPT multi-strategy virtualization & precision navigator
│   ├── store.js               # Persistent outline cache with LRU eviction
│   ├── storage.js             # Cross-browser storage adapter (MV2 / MV3 compat)
│   ├── popup.html             # Extension settings popup UI
│   ├── popup.css              # Settings popup styling
│   ├── popup.js               # Settings interactions & cache management
│   ├── style.css              # TOC sidebar, docked mode, animations & scrollbar styles
│   └── test/                  # Test harness & metrics (stripped in production builds)
├── icons/                     # Extension branding icons
├── manifests/                 # Platform manifest definitions
│   ├── chrome_manifest.json   # MV3 manifest
│   └── firefox_manifest.json  # MV2 manifest
├── dev.ps1                    # Inherited development unpack script (outputs to dist/)
├── build.ps1                  # Firefox ZIP packaging (cross-platform pwsh)
├── AGENTS.md                  # Fork development rules and upstream invariants
└── README.md                  # User-facing features & documentation
```

---

## 3. Critical Architectural Invariants

Whenever modifying code in `src/`, preserve these core rules:

1. **Performance is Priority #1**:
   - Animations must strictly touch GPU-composited properties only (`transform`, `opacity`).
   - Never animate `width`, `height`, `left`, `top`, or `margin` during panel collapse/expand. Layout thrashing causes severe frame drops in long conversations.
2. **Never Store Stale DOM Elements Across Virtualization**:
   - In virtualized chats (ChatGPT, Claude), off-screen DOM nodes are continually unmounted and re-mounted.
   - Store stable message IDs / indices (`_storeId`, `data-store-id`), never direct DOM node references.
3. **In-Place DOM Patching**:
   - `createTOC()` uses DocumentFragments and updates existing `<li>` items in-place where possible to avoid full list rebuilds and visual flickering.
4. **CSS Animation Restarts Must Force Reflow**:
   - When restarting a CSS keyframe animation dynamically (e.g. [`pulseContainer()`](src/ui.js)), always read `void element.offsetWidth` between class removal and re-addition. Without this, browsers batch the style recalculation and skip restarting the animation.
5. **Preserve Cross-Browser Compatibility**:
   - Custom scrollbars must include both standard CSS (`scrollbar-width: thin; scrollbar-color: ...`) for Firefox and `::-webkit-scrollbar` for Chromium.
   - Storage operations must use the safe storage adapter (`storage.js`) supporting Chrome callback and Firefox Promise APIs.
6. **Scroll Position Is Layout-Dependent (CRITICAL — ChatGPT New UI)**:
   - ChatGPT's conversation thread scroller has **flipped layouts before and may flip again** (2026-10: `column-reverse`; 2026-11: plain `column`). On `column-reverse` the native `scrollTop` range is **`[-maxTop, 0]`**: `0` is the _newest_ message and `-maxTop` is the _oldest_; assigning a positive value (or `scrollTo({ top: >0 })`) is **silently clamped and does nothing** — this broke every scroll, scan step and jump during the 2026-10 rollout.
   - Never do raw scroll math and never assume a direction. Use the `window.TOC.scroll` helpers in [`store.js`](src/store.js), which expose one logical axis (`0` = oldest, `maxTop` = newest) that behaves identically on both layouts: `getLogical()`, `setLogical()`, `scrollByElement()`, `isReverse()`, `maxTop()`.
   - `scrollByElement()` uses a viewport delta rather than an absolute offset, so it stays correct even while the virtualizer rewrites `scrollHeight` mid-operation.
7. **Git Safety & Permission Policy (CRITICAL)**:
   - **NEVER** run `git commit`, `git tag`, or `git push` without an explicit request or permission from the user.
   - Always prepare changes, run verification checks, and show the proposed commit message or tag command to the user. Wait for user confirmation before executing any Git write operations.
8. **SPA Navigation Must Be Detected Cross-World (CRITICAL — ChatGPT New UI, 2026-10)**:
   - Content scripts run in an **isolated world**, and DOM objects (`window.history` included) get a **separate JS wrapper per world**. Expando patches made from the extension (`history.pushState = …`) are therefore invisible to page scripts: a site router calling its own `pushState` never reaches them.
   - Verified live 2026-10-10: a main-world probe caught the router's `pushState` while the isolated-world patch never fired — chat switches went completely unnoticed and the TOC kept the previous chat's rows forever.
   - Navigation detection must use channels that ARE shared: `location.href` polling (~500 ms), `popstate`/`hashchange` events, and a `MutationObserver` on `<head>` (the route change swaps `<title>`).
8b. **Native Permalink Routing & Query-Only URL Changes (CRITICAL — ChatGPT New UI, v2.0.0)**:
   - **Distant-target jumps go through ChatGPT's own router first** (v2.0.0): `performVirtualJump` writes `?message=<uuid>` via `history.replaceState` + a synthetic `popstate`, and ChatGPT's router materializes the containing turn for ANY node id and lazy-loads every page itself (live: 265-node chat fully mounted in ~2.5–3 s, vs ~25 s under the v1.9.3 pagination hold). The scroll strategies (ratio jump → pagination hold → sweep) remain the safety net — never remove them.
   - **ALL `onUrlChange` listeners must be gated on an actual conversation-id change AND seeded with `Identity.getCurrentId()`**: `main.js` re-init, `store.js` reset, `virtual.js` nav-generation (`activeJumpToken++`), and `virtual.js` `C6.start()` (registered once, never per `start()`). Query-only writes (`?message=…`) must never kill an in-flight jump or disconnect C6; `null` ids (home / non-chat URL) still pass so chat → home → same chat re-initializes.
   - **Docked geometry, popup & overlay traps (v2.0.0)**:
     - `applyPosition`/`applySize` write inline `"important"` styles, so docked mode (`applyDockGeometry`) must also write inline `"important"` and `clearDockGeometry` must only run on a real docked→floating transition (never on theme switches). Skip `handleWindowResize()` while docked and clear `.collapsed` on dock.
     - Never use `<input type="color">` inside the extension popup (native OS dialog steals focus and closes Chrome/Edge popups); keep hover badge contrast on `--toc-accent-contrast` (`#toc-extension` ID specificity beats `.toc-dark`).
     - Keep the landing highlight as a body-level `.toc-nav-flash-overlay` (never mutate host DOM) and re-query live scan/footer nodes in async callbacks across TOC rebuilds.
   - The jump uses `msg.turnId || msg.messageId` (turn-anchor uuid == the turn's `data-turn-key`); the router resolves the CONTAINING turn for assistant sub-nodes too. Success = a **stability window** (element connected + stationary ~3 checks × 140 ms, drift ≤ 4 px), never "a scroll happened". On failure the `?message=` param is scrubbed WITHOUT a second `popstate` (a second event restarts routing mid-read).
   - **A permalink dispatched within ~2 s of a SPA load lands before the router boots and is swallowed** (live 2026-11-30): `nativeStability` detects the static window signature, re-dispatches ONCE at ~3 s, and exits the native phase early at ~8 s when the router never reacted (by then C3 has usually merged, arming the fallback's ratio jump).
9. **Scope Every Turn Query to the ACTIVE Conversation (CRITICAL — ChatGPT New UI, 2026-10)**:
   - During a chat swap ChatGPT keeps the OUTGOING thread mounted: there are **two `.thread-scroll-container` elements** (the old one hidden, `clientHeight === 0`) and a plain `document.querySelector` returns the OLD one. A document-wide `[data-turn-key]` query then absorbs the previous chat's turns into the new store — this is the "every chat adds its messages to the same TOC" bug.
   - Always resolve turns/containers via `window.TOC.dom.activeTurns()` / `window.TOC.dom.threadContainer()` ([`store.js`](src/store.js)): they match containers by the per-turn `[data-chatgpt-selection-conversation-id]`, then fall back to visibility, then newest.
   - **Never** fall back to the unfiltered turn set when the conversation-id filter excludes everything — that fallback IS the leak. An empty result is the correct answer for "all mounted turns belong to another chat".
   - `extractConversationId()` ([`store.js`](src/store.js)) must stay URL-only. A DOM fallback returns the PREVIOUS chat's id while the outgoing thread is still mounted, so `getCurrentId()` never changes and the store is never reset.
   - Any value in `SELECTORS.chatgpt` may be a bare attribute name (`convIdAttr`, `turnKeyAttr`, `unitKeyAttr`) or a full selector (`turnContainerNew`, `scrollContainerNew`). Attribute names go inside `[brackets]`; full selectors must **never** be wrapped again — `[[data-turn-key]]` throws a `SyntaxError` that aborts all of `store.js` on every no-id page load (e.g. `chatgpt.com/`), which kills `ConversationIdentity`, `StoreManager` and the router for the whole page session.
10. **API-First Outline Source (v1.9.2)**:

- `C3` (ChatGPT conversation API) is **ALWAYS on (v1.9.3)** — it is load-bearing for navigation: the ratio jump and the pagination hold both read `apiIndex`/`apiTotal`. The old `experimentalAPI` opt-out setting was removed from the popup (stale stored `false` values are ignored, so pre-1.9.3 opt-outs are migrated automatically). Do not reintroduce a DOM-only mode. `/share/` is always enabled (no auth needed).
- After a successful merge, `C3` stamps `apiIndex` (position in the API's linear branch) on every message and sets `store.apiTotal`. Those two values make the Navigator's ratio jump exact — never drop them from `add` / `update` / `serialize` / `hydrate` / `replaceAll` / `toSnapshot` or navigation silently degrades to the slower directional search.
- `mergeC3Data` matches by exact message UUID first (C6 keys new-UI records with the API's own UUIDs); index/prefix matching stays only for legacy bar stubs.
- Fetch hardening (v2.0.0): two endpoint candidates, a `current_node → parent` completeness walk (a truncated mapping must never seed the outline), a body-covering deadline wrapper (`fetchWithTimeout` — 10 s session/accounts-check, 30 s `CONVERSATION_TIMEOUT_MS` for mapping + pagination pages), `API_FETCH_INIT` on backend-api calls only, a classified auth ladder (404-as-auth → token refresh once → workspace escalation once via `resolveAccountIds()`), and a **bounded** paginated fallback (`MAX_PAGES = 5`).

11. **The Navigator Never Lies (v1.9.2)**:

- On the new UI, `Navigator.navigateTo` delegates to `performVirtualJump`, which returns `true` **only** after a mounted element was verified by turn key / message id. Never report success for "a scroll happened" — the UI would suppress its "Message not in view" toast.
- The jump must cancel on user intent (`wheel` / `touchstart` / `pointerdown` / `keydown`), when a newer jump starts (`activeJumpToken`), and on SPA navigation (the module-level `onUrlChange` handler bumps the token so a 12 s jump can never scroll the previous conversation's thread).
- **Navigation Feedback & Re-Click Cancel (v1.9.3)**: When a TOC query or answer is clicked to navigate, that row/badge pulses (`.toc-navigating`) to give immediate visual feedback. Re-clicking the active item cancels the jump via `Navigator.cancelJump()`. User cancellations (re-click or manual scroll) suppress the false `"Message not in view"` toast and surface a clean `"Navigation cancelled"` toast when explicitly cancelled.
- **Scan Stop on Re-Click (v1.9.3)**: Clicking the scan button while scanning invokes `C7.abort()`, halts the async scan loop immediately, restores the original query count, and toasts `"Scan stopped"`.
- **Footer Status Discipline**: At rest the footer displays a pure, centered query count (`X queries`); during active scans (`Scanning... N/M`, or `N/M · incomplete` when C3 expects more) and slow ChatGPT jumps (`onProgress`), `.toc-count` shows temporary progress text and restores the count once finished.
- After C3 stamps positions onto existing records, call `store.sort()` once — the merge sorted _before_ those positions were known, so without the extra sort stamped records keep a heuristic slot and the rendered order is wrong.
- C7's scan step is adaptive: it only grows while consecutive mounted windows overlap (`mountedTurnRange`); on a detected gap it rewinds one step, shrinks (`× 0.6`, floor 0.5 viewport) and rescans. Keep the rewind bounded (`stepGapUndos < 6`) so a bad turn-number parse can never cause a loop.
- The prompt-bar scanner (C1) is **deleted** (v1.9.2) — ChatGPT removed that UI, so its selectors and call sites must not be reintroduced.
- **Older pages are lazy-loaded (2026-11)**: ChatGPT fetches older messages in ~10-turn pages (`GET /backend-api/conversations/<id>/messages?before=<uuid>`) only while the viewport **dwells at the oldest materialized boundary**. Distant jumps and top-region scans must pin logical 0 and re-pin as pages prepend (its scroll anchoring moves `scrollTop` under you); never oscillate/reverse at the boundary — that suppresses the dwell and the target never mounts. The thread scroller may also flip between `column` and `column-reverse`; always route scroll math through `window.TOC.scroll` (see invariant 6), never assume a direction.

---

## 4. Verification & Build Commands

Run from the repository root on Linux:

```bash
git ls-files -z '*.js' | xargs -0 -n 1 node --check
pwsh -NoProfile -File ./build.ps1
unzip -t firefox.zip
```

See [README.md](README.md) for package loading and baseline results.

## 5. Release policy

The fork has a read-only [checks workflow](.github/workflows/checks.yml) for branch pushes and pull requests. It checks syntax, builds the local Firefox ZIP, and verifies the archive. The fork defines no publishing or signing workflow.

A fork version change updates the Firefox manifest and follows the convention in [README.md](README.md). Prepare and verify changes and show the proposed commit or tag before seeking authorization for Git writes. Signing and publication require separate explicit authorization.
