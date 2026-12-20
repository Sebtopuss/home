# Changelog

## 1.0.0-beta.18

- Clearer log: every line starts with the date and time, a lost connection says why (Home Assistant
  closed it, or stopped answering), and stopping the app says "Stopping." instead of looking like a
  lost connection.
- A garbled artwork or camera address now gets a plain "invalid address" answer instead of a
  "device did not respond" error.

## 1.0.0-beta.17

- Steadier connection to Home Assistant: the app now checks every 30 seconds that Home Assistant is
  still answering. A link that hangs without closing (after a Wi-Fi blip or a Home Assistant restart)
  is noticed within about 40 seconds and reconnected, instead of quietly showing old states.
- Phones catch up straight away: when you unlock your phone or switch back to the app after a while,
  it fetches the latest states at once, and a live view that has gone quiet restarts on its own.

## 1.0.0-beta.16

- Compact device menus: lights, TVs, the PC, the Xbox, the oven and the 3D printer keep their main
  controls on screen, and extras (warmth, colour, remote, apps, details, quick start, own settings,
  camera, temperatures, power) each open in their own pop-up.
- Rooms: two or more lights fold into one "Lights" card with an all on/off switch; tap it for every
  light in a pop-up.
- Fixed the colour picker showing as one tall column.

## 1.0.0-beta.15

- Robot vacuum: a new compact menu. A live ring shows cleaning progress or battery, one big
  Start/Pause button sits next to Dock and Find, and cleaning mode, suction, mop water, single rooms,
  care (filter, brushes, sensors) and the map each open in their own pop-up. Dock problems such as a
  full dirty-water tank show at the top.

## 1.0.0-beta.14

- Pup chat: when Pup AI rejects the companion key, the log now says so plainly, and your own chat
  falls back to Pup's web chat instead of saying Pup is napping. Guests need the keys to match.

## 1.0.0-beta.13

- Oven: the temperature is no longer capped at 100 °C while the oven is off. Home Connect only reports
  the real range once the oven is on, so the app now uses your own limits (50–250 °C) until then.

## 1.0.0-beta.12

- Wake-up alarm: the guest room lights now fade in like a sunrise over 15 minutes. A new sleep mode
  keeps the lights off until the alarm (or for up to 12 hours on its own).
- Rooms: Downstairs is gone; there is a Hallway and a 2nd floor hallway. A room the import file moves
  every device out of is removed.
- Fixed devices pointing at the wrong or dead entities (dining table lamp, guest room overhead lights,
  hallway light, speakers). The Nest is now in the kitchen, the former kitchen speaker behind the couch.
- Offline devices are tucked into an "Offline" section at the bottom of a room.
- Android TVs (the bedroom TV): apps and inputs work through the TV's remote, with proper app names.
- Duplicate quick actions for the same scene are shown once.

## 1.0.0-beta.11

- New look: black with neon pink. Whatever is on glows pink. The sun button switches to a light
  version; black is the default.
- The washroom is now called Bathroom. The import file can rename a room once; renames in Settings stick.

## 1.0.0-beta.10

- Pup chat waits for slow answers (up to 90 seconds) instead of saying Pup is napping.
- Rooms can share heating: the dining room now shows the living room thermostat and borrows its
  temperature. Set it per room in Settings ("Shares heating with").

## 1.0.0-beta.9

- Music tab, rebuilt on Music Assistant: pick a speaker, see what's playing with big artwork,
  play/pause, skip, shuffle, repeat and volume. Search songs, artists, albums, playlists and radio,
  or browse your library. Tap to play, or use + for play next, add to queue and start radio.
  Music playing on another speaker can be moved to the one you picked.
- Lighting settings per room (owner): a lamp button in the room header lists adaptive lighting
  switches and the automations that control that room's lights, each with an on/off toggle.
- Cameras (owner): every house camera on Home, with a bigger live view on tap.
- Robot vacuum: "Clean one room" chips send it to a single Home Assistant area.

## 1.0.0-beta.8

- Oven: works exactly like the "new dash AI" dashboard when its scripts exist. That means quick
  starts (pizza, fries, oven snacks, cake, roast, reheat), your cookbook recipes, your own settings
  with all modes, preheat first, a "food is in" button when it's hot, +5/+10 min, pause/resume and stop.
- Routines row on Home: Movie time, Heating boost, and Sleep mode and Security mode as on/off
  toggles (owner only). Helper switches (input_boolean) can now be routines.
- Doorbell: when someone rings, Home shows a live snapshot from the door camera for 3 minutes.
- Home chips: bins out tonight (Afvalwijzer), fridge door open, rain within the hour.
- Shopping list: your HA shopping list on Home; anyone can add and tick off items.
- Logging in as owner keeps you on the page you were on.

## 1.0.0-beta.7

- Xbox (new "Game console" type): power, what's playing, play/pause, and a controller with d-pad,
  A/B/X/Y, Xbox, View and Menu buttons. Your Xbox account shows whether you're online and what
  you're playing, even when Home Assistant can't reach the console. Storage and gamerscore are under
  "Xbox details".
- Home: Pup's latest thought is now one tidy row under the greeting with a Chat button, instead of
  loose text at the bottom.

## 1.0.0-beta.6

- Room climate no longer picks up the fridge's inside temperature; a room's thermostat or weather
  entity fills in temperature or humidity when the room has no sensor of its own.

## 1.0.0-beta.5

- TV: turns on with its wake-on-LAN button when it is off, and a "TV details" list shows what its
  MQTT companion reports (picture mode, HDR, signal, sound output, panel hours…). Both are found automatically.
- PC control (HASS.Agent): what's playing, media keys, volume, open apps, GPU and video memory,
  Pup's AI model and Discord status; sleep and shut down for the owner, with a confirm step.
- Every room shows its temperature and humidity, found from the sensors in the matching HA area.
- Cleaner room summaries ("1 of 2 lights on · TV on"), tiles only glow when lights are on, and the
  two loose temperature chips on Home are gone.

## 1.0.0-beta.4

- Wake-up alarm for a room (the old guest sleep mode, improved): pick a time, motion lights stay
  off until then, and at that time the room's lights fade on over five minutes. Survives restarts.
- Printer popup: camera still that refreshes every few seconds, progress, layers and temperatures.

## 1.0.0-beta.3

- Owner login is now a button at the top of Home.
- Dishwasher (Home Connect): status, door, programme, progress and when it's ready.
- 3D printer: camera still, file, progress, time left, layers, nozzle/bed/chamber temperatures,
  filament warnings and the printer light; owner can pause, resume and stop (with confirm).
- Running appliances show up in "Happening now" and on room tiles, with a progress bar on their card.
- A changed import file now adds new devices to existing settings once, without touching the rest.

## 1.0.0-beta.2

- Tap any device for a full popup: TVs and speakers show artwork, what's playing, progress, skip,
  volume, a remote with channel buttons and an app/input picker; lights get warm/cool white and colours;
  heating shows humidity and whether it is heating; the vacuum gets suction levels and "find it".
- Oven support (Home Connect): programme, temperature and time with a confirm step; it explains why it
  can't start (door open, remote start off…) and shows progress and a stop button while cooking.
- Pup now uses the same live picture as your Home Assistant dashboards.
- Home has a "Happening now" strip; rooms are grouped and get a "Lights off" button.

## 1.0.0-beta.1

First version of the rebuild.

- New Lamplight look with light, dark and automatic theme, English and Dutch.
- Home with greeting, shortcuts and room tiles that glow when something is on; room pages with
  lights (brightness, colour), heating within limits, TV with remote, speakers, vacuum, scenes and readings.
- Music tab with every speaker and TV.
- Pup tab with his current mood and thought, and chat (guests too, once Pup AI offers the guest endpoint).
- Owner mode with Settings: search-to-add devices, rooms with icons and order, shortcuts, Pup switches,
  welcome text, history with restore.
- Live updates on every phone; works on the home network only.
