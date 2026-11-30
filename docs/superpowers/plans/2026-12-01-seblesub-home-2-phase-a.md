# Seblesub Home 2 — Phase A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working, installable Seblesub Home 2 add-on with live HA state, generic typed devices, owner Settings, dark mode UI and the Pup tab, running side by side with 0.17.

**Architecture:** Node 24 HTTP server (TypeScript via type stripping, zero runtime deps) holds one HA WebSocket, a validated config in `/data`, sessions, and typed adapters; it serves a Preact SPA and pushes a role-filtered view model over SSE. Phase B (separate plan) ports the specialised 0.17 features onto the same adapter/feature interfaces.

**Tech Stack:** Node 24 (`node:test`, global `WebSocket`, `node:crypto` scrypt), Preact 10 + Vite 6 + TypeScript 5, HA add-on (Supervisor), Docker `node:24-alpine`.

**Spec:** `docs/superpowers/specs/2026-12-01-seblesub-home-2-design.md`

## Global Constraints

- Add-on dir `seblesub_home/`, slug `seblesub_home`, name `Seblesub Home 2`, default host port 8098, container port 8099, `homeassistant_api: true`, `map: [homeassistant_config:ro]`, arch `aarch64, amd64`.
- Options: `allowed_networks` (list str, private IPv4 CIDR only; empty → refuse to start), `allowed_hosts` (list str, exact `host:port`), `owner_password` (`password`, min 8 chars).
- No personal data in the repo: no entity IDs, names, locations. Fixtures use invented IDs like `light.demo_couch`.
- Server has zero runtime npm dependencies. Front end deps: `preact`, dev: `vite`, `@preact/preset-vite`, `typescript`.
- Guest heating default limit 18–22 °C; media volume default cap 60 %; owner session 30 min; lockout 5 tries / 15 min per IP; guest Pup chat 20 msgs / 10 min per session; API rate limit 180 req/min per IP; request body ≤ 16 KB (settings) / 1 KB (others).
- All error bodies are `{error: string}` with human text; never forward HA error text.
- Copy: EN and NL for every UI string.

## Review Focus

1. **HA connection drops / HA restarts** — phones show an "offline" banner, devices become non-interactive, server reconnects with backoff (1→30 s) and resends a full view. (Task 4, Task 6)
2. **Entity deleted or renamed in HA** — the device renders as unavailable for phones and Settings flags it "missing in Home Assistant"; nothing crashes. (Task 5, Task 12)
3. **Two phones editing Settings at once** — second save gets 409 "Settings changed on another phone, reload". (Task 2, Task 6)
4. **Phone sleeps / loses Wi-Fi** — SSE auto-reconnects and re-syncs the full view; stale CSRF after server restart triggers a silent session refresh, not an error toast. (Task 6, Task 10)
5. **Guest crafting requests** — owner-only device ids, unknown actions, out-of-range values and extra keys all return 400/403 without calling HA. (Task 5, Task 6)

---

### Task 1: Add-on scaffold and options

**Files:**
- Create: `repository.yaml`, `seblesub_home/config.yaml`, `seblesub_home/package.json`, `seblesub_home/tsconfig.json`, `seblesub_home/server/options.ts`, `seblesub_home/test/options.test.ts`, `.gitignore`, `README.md`

**Interfaces:**
- Produces: `loadOptions(raw: unknown): Options` where `Options = {networks: Cidr[], hosts: string[], ownerPassword: string}`, `Cidr = {address: string, prefix: number}`; throws `Error` with human text. `isAllowedAddress(ip: string, networks: Cidr[]): boolean`.

- [ ] Step 1: Tests `rejects empty networks`, `rejects public CIDR 8.8.8.0/24`, `rejects prefix wider than private range (10.0.0.0/7)`, `accepts 192.168.1.0/24`, `rejects password shorter than 8`, `isAllowedAddress('192.168.1.87', [192.168.1.0/24]) === true`, `isAllowedAddress('192.168.2.1', …) === false`, `isAllowedAddress('::ffff:192.168.1.5', …) === true`.
- [ ] Step 2: Run `npm test` → FAIL (module missing).
- [ ] Step 3: Implement with `node:net` `BlockList`. Scripts: `"test": "node --test --experimental-strip-types test/"`.
- [ ] Step 4: Run `npm test` → PASS.
- [ ] Step 5: Commit `feat: add-on scaffold and option validation`.

### Task 2: Config schema and store

**Files:**
- Create: `server/config/schema.ts`, `server/config/store.ts`, `test/config.test.ts`

**Interfaces:**
- Produces:
  - `type DeviceType = 'light'|'switch'|'fan'|'climate'|'tv'|'media'|'vacuum'|'scene'|'script'|'sensor'|'binary_sensor'`
  - `type Audience = 'guest'|'owner'`
  - `interface Room {id: string; name: string; icon: string}` (order = array order)
  - `interface Device {id: string; entity: string; type: DeviceType; name: string; room: string; audience: Audience; limits?: {minTemp?: number; maxTemp?: number; maxVolume?: number}}`
  - `interface QuickAction {id: string; entity: string; name: string; icon: string; audience: Audience}`
  - `interface Config {version: number; rooms: Room[]; devices: Device[]; quickActions: QuickAction[]; welcome: {en: string; nl: string}; pup: {enabled: boolean; guestChat: boolean}}`
  - `validateConfig(raw: unknown): Config` — throws `ConfigError(message)`; `DOMAINS: Record<DeviceType, string[]>` (light→light, switch→switch|input_boolean, fan→fan|switch, climate→climate, tv→media_player, media→media_player, vacuum→vacuum, scene→scene, script→script, sensor→sensor|weather, binary_sensor→binary_sensor); `defaultLimits(type): Device['limits']`.
  - `class ConfigStore {constructor(dir: string, importPath?: string); load(): Config; get(): Config; save(next: Config, expectedVersion: number): Config; backups(): {version: number; savedAt: string}[]; restore(version: number): Config; onChange(fn: (c: Config) => void): void}` — `save` throws `VersionConflict` when `expectedVersion !== current.version`; writes atomically (tmp + rename); keeps last 10 in `dir/backups/`.

- [ ] Step 1: Tests: `rejects entity whose domain does not match type`, `rejects device in unknown room`, `rejects duplicate ids`, `rejects climate limits outside 5–30 or min>max`, `rejects maxVolume > 100`, `rejects ids not matching /^[a-z0-9-]{1,40}$/`, `rejects names > 40 chars`, `defaultLimits('climate') deepEquals {minTemp:18,maxTemp:22}`, `defaultLimits('media').maxVolume === 60`, `save bumps version`, `save with stale version throws VersionConflict`, `keeps only 10 backups`, `load imports importPath once when no config exists`, `invalid import file → empty default config + logged warning, no throw`.
- [ ] Step 2: Run → FAIL. Step 3: Implement. Step 4: Run → PASS.
- [ ] Step 5: Commit `feat: config schema, validation and versioned store`.

### Task 3: Request guards, sessions and owner auth

**Files:**
- Create: `server/http/guards.ts`, `server/auth/sessions.ts`, `server/auth/password.ts`, `test/guards.test.ts`, `test/sessions.test.ts`

**Interfaces:**
- Consumes: `isAllowedAddress` (Task 1).
- Produces:
  - `checkRequest(req: IncomingMessage, opts: Options): {ok: true} | {ok: false; status: number; error: string}` — order: address → Host exact → Origin equals `http://${host}` when present → `sec-fetch-site: cross-site` rejected.
  - `class RateLimiter {constructor(limit: number, windowMs: number); hit(key: string): boolean}`
  - `class Sessions {constructor(file: string, now?: () => number); getOrCreate(cookie?: string): {id: string; csrf: string; created: boolean}; checkCsrf(id: string, token: string): boolean; isOwner(id: string): boolean; unlock(id: string, ip: string, password: string): 'ok'|'wrong'|'locked'; lock(id: string): void}` — session 12 h, owner 30 min, persisted to `file` (session ids stored as sha256), lockout 5 / 15 min per IP.
  - `hashPassword(pw): string` / `verifyPassword(pw, stored): boolean` using scrypt N=16384, 16-byte salt, timingSafeEqual.
- [ ] Step 1: Tests: each guard rejection with its status (403) and message; `rate limiter blocks 181st hit in a minute`; `csrf mismatch false`; `owner expires after 30 min (fake clock)`; `6th wrong password within 15 min → 'locked' even with right password`; `sessions survive reload from file`; `lock() ends owner mode`.
- [ ] Step 2–4: FAIL → implement → PASS.
- [ ] Step 5: Commit `feat: request guards, persisted sessions, scrypt owner unlock`.

### Task 4: Home Assistant WebSocket client

**Files:**
- Create: `server/ha/client.ts`, `test/fake-ha.ts`, `test/ha-client.test.ts`

**Interfaces:**
- Produces:
  - `interface EntityState {entity_id: string; state: string; attributes: Record<string, unknown>}`
  - `class HaClient extends EventTarget {constructor(url: string, token: string); start(): void; stop(): void; connected: boolean; watch(entityIds: string[]): void; get(entityId: string): EntityState | undefined; callService(domain: string, service: string, data: object): Promise<void>; listEntities(): Promise<{entity_id: string; name: string; area: string|null; domain: string}[]]}` — events: `'state'` (detail: EntityState), `'connection'` (detail: boolean). Uses `subscribe_entities` with `entity_ids`, decodes the compressed `a`/`c`/`r` format, resubscribes when `watch` changes, reconnects with backoff 1,2,4…30 s. `listEntities` joins `config/entity_registry/list`, `config/device_registry/list`, `config/area_registry/list`, and current states for names. `callService` timeout 10 s (20 s for `script`), rejects with generic `Error('Home Assistant did not respond')`.
  - `test/fake-ha.ts`: `startFakeHa(states: EntityState[]): Promise<{url: string; setState(s: EntityState): void; calls: {domain: string; service: string; data: object}[]; drop(): void; close(): Promise<void>}>` built on `node:http` upgrade + minimal WS framing (or `ws`-free handshake).
- [ ] Step 1: Tests: `auth then initial states delivered`, `state change emits 'state'`, `callService records call`, `reconnects after drop and re-delivers states`, `connected false while down`, `callService rejects when down`.
- [ ] Step 2–4: FAIL → implement → PASS.
- [ ] Step 5: Commit `feat: HA websocket client with subscribe_entities and reconnect`.

### Task 5: Device adapters and view model

**Files:**
- Create: `server/devices/adapters.ts`, `server/devices/view.ts`, `test/adapters.test.ts`, `test/view.test.ts`

**Interfaces:**
- Consumes: `Device`, `Config` (Task 2), `EntityState` (Task 4).
- Produces:
  - `interface DeviceView {id: string; type: DeviceType; name: string; room: string; available: boolean; state: string; attrs: Record<string, string|number|boolean|string[]|null>}` — per type only: light `{brightness, dimmable, colorable, color}`; climate `{current, target, min, max, mode}`; tv/media `{volume, muted, title, artist, source, sources, maxVolume}`; vacuum `{status, battery}`; sensor `{value, unit}`; others `{}`.
  - `toView(device: Device, state: EntityState | undefined): DeviceView` — undefined/`unavailable`/`unknown` → `available:false`.
  - `planAction(device: Device, state: EntityState|undefined, action: string, value: unknown): {domain: string; service: string; data: object}` — throws `ActionError(status 400|409, message)`. Actions: light `toggle{boolean}`, `brightness{1..100 int}`, `color{#rrggbb}`; switch/fan `toggle`; climate `temperature{number within limits, step 0.5}`, `mode{'heat'|'off'}` (only if in `hvac_modes`); tv `power{boolean}`, `play_pause`, `volume{0..maxVolume int}`, `mute`, `source{in source_list}`, `button{'UP'|'DOWN'|'LEFT'|'RIGHT'|'ENTER'|'BACK'|'HOME'}` (webostv.button, only if attribute `supported_features` present and integration is webostv — check `attributes.source_list` exists; otherwise 400); media `play_pause|next|previous|mute`, `volume`; vacuum `start|pause|return_to_base`; scene/script `activate`; sensor/binary_sensor none. Unavailable device → 409 "This device is unavailable right now."
  - `buildView(config: Config, get: (id: string) => EntityState|undefined, role: Audience, connected: boolean): ViewModel` where `ViewModel = {role: Audience; connected: boolean; rooms: {id: string; name: string; icon: string; devices: DeviceView[]}[]; quickActions: {id: string; name: string; icon: string}[]; welcome: {en: string; nl: string}; pup: {enabled: boolean; guestChat: boolean}}` — guest role omits owner devices, owner-only quick actions and rooms that end up empty.
- [ ] Step 1: Tests: one per action rule above including `climate 23 with maxTemp 22 → 400`, `volume 61 with default cap → 400`, `toggle on unavailable → 409`, `extra keys rejected (value given for play_pause) → 400`, `guest view excludes owner device and empty room`, `missing entity → available false`, `light attrs never include raw HA attributes beyond the listed keys`.
- [ ] Step 2–4: FAIL → implement → PASS.
- [ ] Step 5: Commit `feat: typed device adapters and role-filtered view model`.

### Task 6: HTTP API and live events

**Files:**
- Create: `server/http/app.ts`, `server/http/static.ts`, `server/main.ts`, `test/api.test.ts`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces: `createApp({options, store, ha, sessions, pup, publicDir, demo}): http.Server`. Routes:
  - `GET /api/session` → sets cookie `sh_sid` (HttpOnly, SameSite=Strict, Path=/, 12 h); returns `{csrf, role}`.
  - `GET /api/events` (SSE) → `event: view` full ViewModel on connect and on every relevant change (debounced 100 ms per connection), `: ping` every 25 s. Role re-evaluated per push.
  - `POST /api/action {device, action, value?}` → adapter → `ha.callService` → `{ok:true}`. Owner-only device for guest → 403.
  - `POST /api/owner/unlock {password}` → 200 / 403 "Wrong password" / 429 "Too many tries, wait 15 minutes". `POST /api/owner/lock`.
  - Owner only: `GET /api/settings` → `{config}`; `PUT /api/settings {config}` → validated save, 409 on version conflict; `GET /api/settings/entities?q=` (≤ 50 results, excludes domains not in `DOMAINS`, never `lock|alarm_control_panel|camera`); `GET /api/settings/backups`; `POST /api/settings/restore {version}`.
  - `quick action`: `POST /api/action {device:<quickActionId>, action:'activate'}`.
  - Static: SPA files from `publicDir`, `index.html` fallback for non-`/api` GETs. Headers: CSP `default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`, `nosniff`, `no-referrer`, `Cache-Control: no-store` for `/api`, long cache for hashed assets.
  - All mutating routes: session + CSRF header `x-csrf` + `content-type: application/json`.
  - `main.ts`: reads `/data/options.json`, `SUPERVISOR_TOKEN`, `--demo` flag (binds 127.0.0.1:8100, uses demo HA from Task 8).
- [ ] Step 1: Tests against fake HA: `events stream sends view on connect and after state change`, `guest action on owner device → 403 and no HA call`, `missing csrf → 403`, `settings require owner → 403 for guest`, `settings save conflict → 409`, `entities search excludes lock domain`, `config save pushes new view to connected SSE clients`, `HA down → view.connected false and action → 503 'Home Assistant is offline'`.
- [ ] Step 2–4: FAIL → implement → PASS.
- [ ] Step 5: Commit `feat: HTTP API, SSE live view, settings endpoints`.

### Task 7: Pup relay

**Files:**
- Create: `server/pup/client.ts`, `test/pup.test.ts`, `docs/pup-companion-endpoint.md`
- Modify: `server/http/app.ts` (routes), `server/devices/view.ts` (pup block)

**Interfaces:**
- Produces: `class PupClient {constructor(baseUrl = 'http://local-pup-ai:8099', fetcher = fetch); chat(text: string, audience: Audience, thread: string): Promise<{reply: string}>; guestChatAvailable(): Promise<boolean>}` — guest → `POST /api/companion/chat {message, audience:'guest', thread}`; owner → same endpoint, falling back to `POST /api/chat {text}` when the endpoint returns 404. Timeout 30 s. Errors → `PupUnavailable`.
- ViewModel `pup` gains `{line: string|null; mood: string|null; expression: string|null; guestChatReady: boolean}` from entity `sensor.pup_ai_app_thought` (configurable as `config.pup.entity`, default that id — the only HA entity name allowed in code because it is Pup AI's own public sensor).
- Routes: `GET /api/pup/thread` → this session's last 30 messages; `POST /api/pup/chat {text ≤ 500 chars}` → `{reply}`; guest limit 20 / 10 min → 429 "Pup needs a breather, try again in a few minutes"; guest when endpoint missing → 503 "Pup is napping — chat comes back soon". Threads persisted per session in `/data/pup-threads.json`, dropped with the session.
- `docs/pup-companion-endpoint.md`: exact request/response contract, guest-safe rules (no calendar, partner, Chaster, memories, location, device control; no memory writes from guest threads), auth via shared secret header `x-companion-key` stored in both add-ons' options.
- [ ] Step 1: Tests with a fake fetch: `guest uses companion endpoint with audience guest`, `owner falls back to /api/chat on 404`, `guest 21st message in 10 min → 429`, `guest with 404 endpoint → 503 message`, `text > 500 → 400`, `thread persisted and reloaded`.
- [ ] Step 2–4: FAIL → implement → PASS.
- [ ] Step 5: Commit `feat: Pup chat relay with guest-safe routing`.

### Task 8: Demo mode and import tool

**Files:**
- Create: `server/demo.ts`, `tools/make-import.ts`, `test/demo.test.ts`

**Interfaces:**
- Produces: `startDemoHa(): Promise<{url: string; close(): Promise<void>}>` reusing `test/fake-ha.ts` logic moved to `server/ha/fake.ts` (applies service calls to its own states so the demo feels live); `demoConfig(): Config` with invented entities across 4 rooms covering every DeviceType.
- `tools/make-import.ts <legacy-dir> <out.json>` reads the 0.16 sources (lights.json, private.mjs, appliances.mjs constants) and writes a valid `Config` (lights, TVs, thermostat 18–22, fan, vacuum, movie scene; bedroom items owner-only). Output goes to `/mnt/project-files/seblesub/import.json` — never committed.
- [ ] Step 1: Tests: `demoConfig validates`, `demo HA applies light toggle`, `make-import output validates` (run against a tiny invented legacy fixture in `test/fixtures/legacy/`).
- [ ] Step 2–4: FAIL → implement → PASS.
- [ ] Step 5: Commit `feat: demo mode and legacy import tool`.

### Task 9: Design tokens and mockups (checkpoint with Seb)

**Files:**
- Create: `web/src/theme.css`, `/mnt/project-files/seblesub/mockups/index.html` (not committed)

- [ ] Step 1: Three static clickable mockups (Home, Room, Pup) × light/dark in one HTML page, each a distinct direction.
- [ ] Step 2: Publish as an artifact, ask Seb to pick; record the pick in the spec.
- [ ] Step 3: Encode the picked direction as CSS custom properties (`--bg, --surface, --text, --muted, --accent, --on, --danger, --radius`) under `:root` and `[data-theme=dark]`, `prefers-color-scheme` default.
- [ ] Step 4: Commit `feat: design tokens`.

### Task 10: Front-end shell, Home and Room

**Files:**
- Create: `web/index.html`, `web/vite.config.ts`, `web/package.json` (or root workspace), `web/src/main.tsx`, `web/src/api.ts`, `web/src/i18n.ts`, `web/src/store.ts`, `web/src/screens/Home.tsx`, `web/src/screens/Room.tsx`, `web/src/components/DeviceCard.tsx`, `web/src/components/TabBar.tsx`, `web/src/components/OfflineBanner.tsx`, `web/test/api.test.ts`

**Interfaces:**
- Consumes: `/api/session`, `/api/events`, `/api/action` (Task 6), ViewModel types (copy as `web/src/types.ts`, kept in sync by a test that imports both).
- Produces: `api.action(device, action, value?)` with automatic session refresh + one retry on 403 "Refresh"; `useView()` hook backed by an `EventSource` that reconnects; theme switch stored in `localStorage['sh-theme']`; language in `localStorage['sh-lang']` defaulting to browser.
- [ ] Step 1: Tests (node:test on `api.ts` with fake fetch): `retries once after csrf refresh`, `surfaces server error text`.
- [ ] Step 2: Implement shell + screens; device cards per type (light slider + colour, climate stepper within limits, TV remote sheet, media transport, vacuum buttons, sensor value).
- [ ] Step 3: `npm run build` → `dist/` with hashed assets; open demo at 390 px and 1024 px, light and dark, check no horizontal overflow.
- [ ] Step 4: Commit `feat: front-end shell, home and room screens`.

### Task 11: Pup tab

**Files:**
- Create: `web/src/screens/Pup.tsx`, `web/src/components/ChatBubble.tsx`

- [ ] Step 1: Header with Pup face/expression, mood chip, latest line; chat thread from `/api/pup/thread`; composer (500 char cap, disabled while sending, typing indicator); 429/503 messages shown inline as Pup-styled notices.
- [ ] Step 2: Verify in demo (demo Pup client returns canned replies).
- [ ] Step 3: Commit `feat: Pup tab`.

### Task 12: Owner unlock and Settings

**Files:**
- Create: `web/src/screens/Settings.tsx`, `web/src/components/UnlockSheet.tsx`, `web/src/components/DeviceEditor.tsx`, `web/src/components/EntityPicker.tsx`, `web/src/components/RoomEditor.tsx`

- [ ] Step 1: Unlock sheet (password, wrong/locked messages), "Switch to guest" button.
- [ ] Step 2: Settings: device list grouped by room with drag-free up/down ordering; Add device → EntityPicker (search, area shown) → DeviceEditor (name, room, type pre-selected from domain, audience, limits with defaults; warning dialog when making a climate/tv device in an owner room guest-visible); devices whose entity is missing in HA show a red "Missing in Home Assistant" tag; Rooms editor; Quick actions editor; Backups list with restore; "View as guest" toggle (client-side preview using guest filtering rules from the view returned with `?as=guest`, owner-only query param).
- [ ] Step 3: Verify in demo: add a device, it appears on a second browser within 1 s; conflict message when saving from a stale tab.
- [ ] Step 4: Commit `feat: owner unlock and settings`.

### Task 13: Packaging and release check

**Files:**
- Create: `seblesub_home/Dockerfile`, `seblesub_home/DOCS.md`, `seblesub_home/CHANGELOG.md`, `seblesub_home/icon.png`, `seblesub_home/logo.png`, `.github/workflows/test.yml`

- [ ] Step 1: Multi-stage Dockerfile: stage 1 `node:24-alpine` builds web; stage 2 `node:24-alpine` copies `server/`, `dist/`, runs as `node` user, `CMD ["node","--experimental-strip-types","server/main.ts"]`.
- [ ] Step 2: `docker build --build-arg BUILD_ARCH=amd64 seblesub_home` succeeds; `docker run` with `--demo` serves the app.
- [ ] Step 3: Full `npm test` passes; CI workflow runs tests on push.
- [ ] Step 4: DOCS.md: install from repository URL, options, QR guidance, LAN-only warning, side-by-side port 8098.
- [ ] Step 5: Commit `chore: packaging, docs, CI` and tag `v1.0.0-beta.1`.

## Phase B (separate plan, after Seb tries Phase A)

Oven (Home Connect, all 0.17 safety checks), Music Assistant library/search/queue + speaker groups, party mode, guest sleep mode, timed lighting pauses, bedroom alarm, doorbell/oven notices + read-aloud, weather/bins/shopping, presence readings, printer status + camera, Chaster panel (owner-only, never guest), slideshow panel (owner-only), Roborock modes. Each becomes a `Feature` module with the same `state(role)` / `command(role, data)` shape and its own Settings section.
