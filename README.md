# Tessera

An original timed word grid game. Trace words through touching tiles before the clock runs out.

- Modes: Classic (3 min, 4×4), Daily challenge, Timed challenge (1/2/5 min), Big board (5×5), Long words, Practice
- Classic scoring: 3–4 letters 1, 5 letters 2, 6 letters 3, 7 letters 5, 8+ letters 11. In groups, shared words score 0; with 3+ players a word only one player found earns +1.
- Player profile, XP and levels, stats and streaks are saved in the browser (localStorage).
- Definitions on tap come from the free dictionaryapi.dev service.
- Solo, pass and play, or host a group of up to 8 that join by scanning a QR code (no sign-up)

Group play syncs through a free public MQTT broker (HiveMQ, with EMQX as a fallback).
Word list: ENABLE (public domain). QR codes: qrcode-generator (MIT). Sync: MQTT.js (MIT).
