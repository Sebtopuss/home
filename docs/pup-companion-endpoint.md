# Pup AI: companion chat endpoint (for Seblesub Home 2)

Seblesub Home 2 lets guests and the owner chat with Pup from their phones. Phones never talk to Pup directly: the Seblesub Home add-on calls Pup AI over Home Assistant's internal network (`http://local-pup-ai:8099`). This page is the contract Pup AI needs to add.

## Endpoints

### `GET /api/companion/chat`

Readiness probe. Return `200 {"ready": true}` when the endpoint exists. Seblesub Home turns guest chat on when it sees a 200.

### `POST /api/companion/chat`

Request headers: `content-type: application/json`, `x-companion-key: <shared secret>` (Pup AI option `companion_key`; Seblesub Home option `pup_companion_key`). Reject a wrong or missing key with 401 when Pup AI has a key configured.

Request body:

```json
{ "message": "Hi Pup!", "audience": "guest", "thread": "3f9c0e…" }
```

- `message`: 1–500 characters.
- `audience`: `"guest"` or `"owner"`. Set by the Seblesub Home server from the phone's session, never by the phone.
- `thread`: opaque id, stable per phone session (32 hex chars). Use it to keep each conversation's short history separate.

Response `200`:

```json
{ "reply": "Woof! Welcome to the house. Want to know where the snacks are?" }
```

Errors: any non-200 is shown to the phone as "Pup is napping". Never put internal details in error bodies.

## Guest-safe rules (`audience: "guest"`)

Pup in guest mode must not:

- mention or use Seb's calendar, agenda, location, partner/partner-sleeping state, Chaster, memories, diary, notebook facts, Telegram chats or anything from the privacy-sensitive stores;
- run any tool that acts on devices or changes settings;
- write anything from a guest thread into long-term memory or facts.

He may use: his personality, current mood, the house's public facts (weather, bin day, which rooms exist), and the guest thread's own last ~10 messages. Prefer the local model; follow the existing strict-cloud-privacy setting.

## Owner (`audience: "owner"`)

Same behaviour as Pup's own web chat (full Pup), with the thread id kept separate from the web channel if convenient. Until this endpoint exists, Seblesub Home falls back to `POST /api/chat {"text"}` and reads the reply from `GET /api/chat?channel=web`.

## Limits

Seblesub Home already limits guests to 20 messages per 10 minutes per phone. Pup AI may add its own limit; return 429 if so.
