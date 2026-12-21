# Seb's Epic Auto Zoomies

A tiny parody idle autobattler. Seb fights his way through the house level after level, by himself:
dust bunnies, lost socks, the Mailman, THE BATH, and then it loops with tougher Ascended, Mega and
Ultra versions. It opens from the Home Assistant sidebar (**Seb's Zoomies**).

## How it plays

- **Levels** never reset. Every 5th level is a boss. Use ◀ ▶ to pick any level you've unlocked.
- **Auto-fight** repeats fights on its own. With **Push forward** on, Seb moves up a level after a
  win and drops back a level after a loss, so he grinds gear where he can win.
- **Loot**: fights drop items, bosses always do. Items go to your stash (30 places). A copy of an
  item you already own levels it up, up to ★5. Equip up to 5 items (6 after level 10, 7 after 25,
  8 after 50). Tap an item to equip, unequip or scrap it.
- **Set bonuses**: every item has tags (🦷 Chomp, 🧸 Fluff, ⚡ Zoomies, 🍕 Snack, 🔊 Squeak, ✨ Sparkle,
  💧 Slobber). Equip 2, 4 or 6 with the same tag for a bonus. That's where builds come from.
- **Treats** buy training (permanent ×1.10 damage or HP per level, attack speed, more treats) and
  items in the shop, which gets new offers after every boss.
- **Power-ups**: every 5 wins you pick one of 3, drawn at random from a pool of 22 (Zoomies Surge, Vampire
  Nibble, Double Bite, Power Nap, Gotcha!, Prickly Fur, Party Hat, Certified Goofball and more). Each lasts 25 fights, and picking the same one again
  stacks it up to 3×. Golden ✨ shiny ones are twice as strong.
- **Pause** (button, or the space bar) freezes everything, including fights while you're away, until
  you resume.
- **While you're away** (up to 8 hours) Seb keeps fighting with auto-fight on. You get a summary
  when you come back.

If `sensor.pup_heart_mood` exists, Pup's mood gives a small buff (happy: more treats, grumpy: more
damage, sad: more HP, sleepy: more loot while you're away).

## Stickers

Seb is drawn with the stickers already in Home Assistant at `/config/www/pup-ai/expressions/*.png`
(the Pup AI set). The add-on reads them read-only. Every sticker he shows goes into the sticker album.

## Save

Progress is saved in the add-on (so it follows you between devices) and in the browser.
