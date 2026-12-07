# Windfall Cup

A cozy three-a-side party game for one TV and a handful of phones. Pop pips at a runaway apple and roll it into the other team's goal.

## Play

1. Open the page on the phone you're mirroring to the TV and tap **Use this phone as the big screen**.
2. Everyone else scans the QR code on the TV (or opens the page and types the room code) and taps their face.
3. Left thumb runs. Tap **Shoot** for a quick pip, hold it to charge a big one.

No accounts and no install. The whole game is `index.html`.

## How the phones talk

Each message goes out over WebRTC (PeerJS) and public MQTT relays at once, and the receiver keeps the newest. The four-letter room code is the only gate, so treat rooms as public.
