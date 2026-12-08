# Windfall Cup

Cozy three-a-side party games for one TV and a handful of phones.

- **Windfall Cup** (`/`): soccer with pip shooters. Pop pips at a runaway apple and roll it into the other team's goal.
- **Windfall Ice Cup** (`/hockey/`): pond hockey. Skate, pass, check and one-time it past the snowman in goal.

Also here: **Tidebreak** (`/tidebreak/`), a solo jet dogfighting game for one phone and a controller. It is not a party game. It shares the repo for the same full-screen install, and it keeps working offline after the first load.

## Play

1. Open the page on the phone you're mirroring to the TV and tap **Use this phone as the big screen**.
2. Everyone else scans the QR code on the TV (or opens the page and types the room code) and taps their face.
3. Left thumb runs. Tap **Shoot** for a quick pip, hold it to charge a big one.

No accounts and no install. Each game is a single `index.html`.

For a clean big screen with no browser bars, add the page to the Home Screen on the phone you mirror (Share, then Add to Home Screen) and open it from there.

## How the phones talk

Each message goes out over WebRTC (PeerJS) and public MQTT relays at once, and the receiver keeps the newest. The four-letter room code is the only gate, so treat rooms as public.
