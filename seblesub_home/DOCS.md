# Seblesub Home 2

A phone-first remote for your house. Guests scan the QR code on the home Wi-Fi and get
the rooms, lights, heating, music and Pup. You unlock owner mode with a password to see
everything and to add or change devices from your phone.

## Install

1. In Home Assistant go to **Settings → Add-ons → Add-on store → ⋮ → Repositories** and add
   `https://github.com/Sebtopuss/home`.
2. Install **Seblesub Home 2**.
3. Fill in the options below, then start it.

While you try it out it runs on port **8098**, next to the old Seblesub Home on 8099.
When you are happy, stop the old add-on and change this add-on's port to 8099 under
**Network**, so the printed QR code keeps working.

## Options

| Option | What to put there |
| --- | --- |
| `allowed_networks` | Your home network, for example `192.168.1.0/24`. Only private networks are accepted. Phones outside it are refused. |
| `allowed_hosts` | The addresses people type or scan, with port, for example `homeassistant.local:8098` and `192.168.1.87:8098`. Anything else is refused. |
| `owner_password` | At least 8 characters. Unlocks owner mode (Settings, owner-only devices). Five wrong tries locks it for 15 minutes. |
| `pup_companion_key` | Optional. Shared key for Pup AI's guest chat endpoint (see `docs/pup-companion-endpoint.md`). Leave empty if you don't have it. |

## Adding devices

Unlock owner mode (the **Owner login** button at the top of Home), open **Settings** and tap
**Add a device**. Search for anything in Home Assistant, pick it, choose a room and whether
guests may use it, then tap **Save**. Every phone updates straight away. Earlier versions of
your settings are kept under **History** and can be restored.

On first start the add-on imports `/homeassistant/seblesub_home/import.json` if it exists
and no settings were saved yet. If that file changes later, devices in it that were never
imported before are added on the next start (with their rooms); devices you already have, or
deleted on purpose, are left alone.

Appliances are added by their status sensor and the add-on finds the rest of the device itself:
pick **Oven Operation state** or **Dishwasher Operation state** (Home Connect), or a 3D printer's
**Print Status** sensor. The dishwasher is status only. The printer shows its camera, progress,
time left, layers and temperatures, and has its light switch; pausing and stopping a print is
owner-only and asks first.

**Found automatically:** a TV's wake-on-LAN button and MQTT companion device (matched by the TV's
network address), a PC's HASS.Agent buttons and sensors (matched by the PC's name; add the PC by
its HASS.Agent media player and pick "PC"), an Xbox's remote, storage and signed-in account (add the
console's media player and pick "Game console"), and each room's temperature and humidity (from sensors
in the Home Assistant area with the same name, such as "Study room" for "Study"). The add-on log
lists which climate sensors it picked per room.

A **wake-up alarm** is added by picking the room's motion-light automation and choosing
"Wake-up alarm". Guests pick a time up to 24 hours ahead; the automation is paused until then,
and at that time it is switched back on and the room's lights fade on to 40 % over five minutes.

## Safety

- It only answers on your home network and on the hosts you list. Do not forward its port
  to the internet.
- Guests can only use the devices you mark for **Everyone**, and only through fixed controls:
  heating stays within your limits and volume under your cap.
- Pup chat for guests is rate-limited to 20 messages per 10 minutes per phone.

## QR code

Point the QR code at `http://<your-ha-address>:<port>/`, using one of your `allowed_hosts`.
