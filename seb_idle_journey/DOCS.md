# Seb's Epic Auto Zoomies

A tiny parody autobattler. You build Seb a loadout from household items, then he fights his
way through the house by himself: dust bunnies, lost socks, the Mailman and, finally, THE BATH.
It opens from the Home Assistant sidebar (**Seb's Zoomies**).

## How a run works

- 15 fights in 5 rooms. Every third fight is a boss. You have 4 hearts; losing a fight costs one.
- Before each fight you visit the shop: 5 items, reroll for 1 🦴. Every fight pays treats, wins pay more.
- The backpack holds 5 items (6 after the first boss, 7 after the third). Tap an item to see it or sell it.
- Buying an item you already own levels it up, up to ★3.
- Every item has tags: 🦷 Chomp, 🧸 Fluff, ⚡ Zoomies, 🍕 Snack, 🔊 Squeak, ✨ Sparkle, 💧 Slobber.
  Own 2, 4 or 6 items with the same tag to unlock that set's bonus. That's where the builds come from:
  crit Sock of Destiny builds, slobber poison, stun-lock squeaks, unkillable cheese tanks.
- Foes have traits too: armored, fast, thorny, regenerating, squeaky (stuns Seb), enraging, exploding.
- Fights past 25 seconds hit bedtime: everyone gets sleepy and takes growing damage.

If `sensor.pup_heart_mood` exists, Pup's mood gives a small buff (happy: extra starting treats,
grumpy: more bite, sad: more HP, sleepy: a free reroll in every shop).

## Stickers

Seb is drawn with the stickers already in Home Assistant at `/config/www/pup-ai/expressions/*.png`
(the Pup AI set). The add-on reads them read-only. His face follows the fight, and every sticker
he shows goes into the sticker album.

## Save

Progress is saved in the add-on (so it follows you between devices) and in the browser.
