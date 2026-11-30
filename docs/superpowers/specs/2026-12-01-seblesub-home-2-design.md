# Seblesub Home 2 — design

Approved by Seb on 2026-12-01. Living copy: https://claude.ai/artifact/U4TYzhCzs1y6SBXhPSJy7x

## Why

Seblesub Home is the phone page Seb and guests use to run the house. Seb wants a from-scratch rebuild:

1. Look nicer, with a dark mode.
2. Easier to add things (today every new device is a code change).
3. Pup AI in the app, with a way to chat to him — guests too.

The no-login, home-Wi-Fi-only, scan-a-QR-code guest experience stays.

## Goals

- Every 0.17 feature carries over (Phase B for the specialised ones). Pup replaces the old help assistant.
- Modern design, light + dark, follows the phone, manual switch remembered.
- Adding a device/room/quick action takes under a minute from an owner-only Settings screen, no rebuild.
- Pup tab: current line, mood, face, chat box for guests and owner.
- Live state from one HA WebSocket shared by all phones; no polling.
- Settings, sessions, alarms, pauses and chat threads survive restarts (stored in `/data`).

## Non-goals

LAN-only stays (no remote access). Web page, not a native app. Not a replacement for HA's own admin UI.

## Anti-goals

- A guest reaches a device, setting or personal fact Seb did not choose to share.
- Pup tells a guest something private (calendar, partner, Chaster, memories, location).
- Settings becomes a general HA remote that can call any service.
- Existing safety limits (oven, heating 18–22 °C, volume caps) are lost.

## Approaches

| Option | Verdict |
| --- | --- |
| 1. New add-on with built-in owner Settings screen | **Picked** |
| 2. Same add-on driven by HA labels | Rejected: fixed limits, a wrong label silently exposes a device |
| 3. HA dashboard + guest account | Rejected: login needed, limits unenforceable, no QR flow |

## Design

- One HA WebSocket (`ws://supervisor/core/websocket`, `SUPERVISOR_TOKEN`), `subscribe_entities` for configured entities only, cached. Phones get Server-Sent Events filtered by role.
- Typed device adapters with fixed actions and limits; phones send `{device, action, value}`; no general service proxy.
- House features (Phase B): party mode, sleep mode, lighting pauses, bedroom alarm, notices + read-aloud, weather, bins, shopping, printer, Chaster, slideshow (owner-only panel for the e621 Slideshow Web add-on, port 8765), oven, Music Assistant library.
- `/data` holds settings (last 10 versions kept), sessions, timers, Pup threads.
- Stack: Node 24 server in TypeScript (type stripping, no build), Preact + Vite front end built in the Docker image, EN/NL, installable to home screen, demo mode with fake devices.
- Settings (owner only): add device by searching HA entities (type detected, safe default limits: heating 18–22 °C, volume ≤ 60 %, oven 50–250 °C), name, room, audience Guests+owner / Owner only, limits. Rooms, order, quick actions (scene/script), welcome text. "View as guest". First start imports `/homeassistant/seblesub_home/import.json` once.
- Look: card-based, large tap targets, bottom tabs Home, Rooms, Music, Pup, Settings (when unlocked). Seb picks from light/dark mockups before UI build. **Picked: A · Lamplight** (warm neutrals, amber when a light is on; Manrope), 2026-12-01.
- Pup tab: face, mood, latest line (`sensor.pup_ai_app_thought`), chat thread, pat button. Server-side relay to Pup AI with its own token. Guests: guest-safe Pup, 20 messages / 10 min / phone. Owner: full Pup. Guest chat needs a new Pup AI endpoint `POST /api/companion/chat {message, audience, thread}` (Pup AI source not reachable yet; owner chat uses Pup's existing web chat meanwhile).

## Security

- Owner password: hidden add-on option, scrypt hash, 5 wrong tries → 15 min lockout per client IP, 30 min owner session, ends on "Switch to guest".
- Kept: private-IPv4 subnet allowlist, exact Host allowlist, Origin + CSRF checks, strict CSP, rate limits, friendly errors that never leak HA responses.
- Only typed adapters; no raw service calls. Warning before making oven/bedroom devices guest-visible; Chaster never guest-visible.
- Limits enforced on the server. HA and Pup tokens never leave the server. Guest/owner tag set by the server.

## Rollout

1. Build + test in demo mode. 2. Seb picks a look. 3. Install as separate add-on `Seblesub Home 2` on port 8098 next to 0.17. 4. Seb tries it. 5. On go: old add-on stopped (not deleted), new one moves to 8099 so the printed QR keeps working.

## Decided

- Delivery: public GitHub repo `Sebtopuss/home` installed as an HA add-on repository. The code holds nothing personal (no entity IDs, names, Chaster details).
- Day-one import file `/homeassistant/seblesub_home/import.json` (mapped read-only).
- Slideshow kept, owner-only.
