# Seb's Epic Idle Zoomies

A tiny parody idle RPG. Seb zooms through the house on his own, biting dust bunnies,
lost socks and, eventually, THE BATH. It opens from the Home Assistant sidebar (**Seb's Zoomies**).

## Install

1. **Settings → Add-ons → Add-on store → ⋮ → Repositories**: the `https://github.com/Sebtopuss/home`
   repository is probably already there (it's the one with Seblesub Home). If not, add it.
2. ⋮ → **Check for updates**, then install **Seb's Epic Idle Zoomies**.
3. Start it and turn on **Show in sidebar**.

## How it plays

- Seb fights by himself. Every foe drops treats 🦴. Spend them on upgrades.
- Tap a foe to boop it. Skills (ARF!, Puppy Eyes, Pizza Goblin) unlock as you go; tick
  **Auto-use skills** to let Seb handle it.
- Every 10th wave is an elite or a zone boss with a 30-second timer. Lose and Seb farms the wave
  before it until you press **Challenge the boss again**.
- From stage 15 you can take a **Big Nap**: back to stage 1 for Dream Bones, each worth +10% bite
  and treats forever.
- Seb keeps earning while you're away (half speed, up to 12 hours).
- If `sensor.pup_heart_mood` exists, Pup's mood gives a small buff (happy: more treats,
  grumpy: more bite, sleepy: better nap treats, and so on).

## Stickers

The game uses the Seb stickers that are already in Home Assistant at
`/config/www/pup-ai/expressions/*.png` (the same ones as the Pup AI dashboard). The add-on reads
them read-only. Missing stickers show a 🐶 instead.

## Save

Progress is saved in the add-on (so it follows you between devices) and in the browser.
Uninstalling the add-on deletes the save.
