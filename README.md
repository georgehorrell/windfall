# Windfall Cup

Cozy three-a-side party games for one TV and a handful of phones.

- **Windfall Cup** (`/`): soccer with pip shooters. Pop pips at a runaway apple and roll it into the other team's goal.
- **Windfall Ice Cup** (`/hockey/`): pond hockey. Skate, pass, check and one-time it past the snowman in goal.
- **Voxel Quarry** (`/quarry/`): a solo block-building survival game for one phone and a gamepad. Mine, craft, smelt, then wire up machines and a quarry.

## Play

1. Open the page on the phone you're mirroring to the TV and tap **Use this phone as the big screen**.
2. Everyone else scans the QR code on the TV (or opens the page and types the room code) and taps their face.
3. Left thumb runs. Tap **Shoot** for a quick pip, hold it to charge a big one.

No accounts and no install. Each party game is a single `index.html`.

For a clean big screen with no browser bars, add the page to the Home Screen on the phone you mirror (Share, then Add to Home Screen) and open it from there.

## Voxel Quarry

Open `/quarry/` in Safari, press any button on the controller, and play. Add it to the Home Screen for full screen; after the first visit it also works offline. In the Home Screen copy, tap the screen once first: iOS only passes controller input and sound to a web app after a touch.

It keeps several worlds, each saved in that browser on that phone. The Worlds screen (View button, or the controls card) can copy a world out as a save code and load one back in, which is how a world moves between Safari, the Home Screen copy and another device.

To play on a laptop with the phone as the controller, open the game on the laptop, go to Settings, then Phone controller, and scan the code with the phone. The phone page (`quarry/pad.html`) passes through the controller clipped to it, or shows touch controls. It uses the same no-account link as the party games: WebRTC, with public MQTT relays as the fallback, gated only by the five-letter code.

It is plain files with no build step: `quarry/index.html` loads the scripts in `quarry/js/`. Sound effects are synthesised in code.

Block and item textures come from the Pixel Perfection resource pack (CC BY-SA 4.0), packed into `quarry/js/pack.js` by `quarry/tools/build_pack.py`. The music in `quarry/music/` is from the Terasology soundtrack by Chris Köbke. Both are credited, with licences and the changes made, in [`quarry/CREDITS.md`](quarry/CREDITS.md) and on the game's Credits screen. Settings can switch back to the game's own textures and generated music; the music also falls back to generated when the tracks cannot load, such as offline.

## How the phones talk

Each message goes out over WebRTC (PeerJS) and public MQTT relays at once, and the receiver keeps the newest. The four-letter room code is the only gate, so treat rooms as public.
