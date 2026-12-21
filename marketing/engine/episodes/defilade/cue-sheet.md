# Cue sheet: Defilade | Dealbreaker?

Song excerpt 84.57–114.31 s (29.74 s, 1784 frames at 60 fps). Return P07 at 107.694 s on beat 40: low end +4.8 dB after the calmer section from 92.28 s; texture change on beat 24 at 98.45 s. Pulse 0.771 s (half-time of 155.67 BPM).

| Beat | Song time | Edit time | Frame | Anchor | Operation | Copy |
|---:|---:|---:|---:|---|---|---|
| 0 | 84.57 | 0 | 0 | yes | replace | THIS GAME |
| 1 | 85.18 | 0.61 | 37 |  | append | USED AI. |
| 2 | 85.725 | 1.155 | 69 |  | hold | — |
| 4 | 86.695 | 2.125 | 128 |  | replace | HERE’S WHAT |
| 5 | 87.263 | 2.693 | 162 |  | append | THE DEV DISCLOSED. |
| 8 | 89.054 | 4.484 | 269 |  | replace | AI-ASSISTED / IN-GAME TEXT |
| 10 | 89.966 | 5.396 | 324 |  | replace_detail | BUILDINGS |
| 12 | 91.124 | 6.554 | 393 |  | replace_detail | SOME EFFECTS |
| 14 | 92.279 | 7.709 | 463 |  | hold | — |
| 16 | 93.431 | 8.861 | 532 |  | replace | KEEP READING. |
| 18 | 94.427 | 9.857 | 591 |  | hold | — |
| 20 | 95.747 | 11.177 | 671 |  | replace | HUMAN-MADE |
| 21 | 96.134 | 11.564 | 694 | yes | add_slot | SOLDIERS |
| 22 | 96.908 | 12.338 | 740 | yes | add_slot | VEHICLES |
| 23 | 97.675 | 13.105 | 786 | yes | add_slot | WEAPONS |
| 24 | 98.447 | 13.877 | 833 | yes | hold | — |
| 25 | 98.836 | 14.266 | 856 |  | replace | ABOUT 99% |
| 26 | 99.605 | 15.035 | 902 |  | append | OF THE ANIMATIONS |
| 27 | 99.997 | 15.427 | 926 |  | append | CAME FROM HUMAN |
| 28 | 100.76 | 16.19 | 971 |  | append | MOTION CAPTURE. |
| 32 | 103.079 | 18.509 | 1111 | yes | replace | DEFILADE / EARLY ACCESS  /  DEC 15, 2026 |
| 34 | 104.237 | 19.667 | 1180 |  | hold | — |
| 36 | 105.41 | 20.84 | 1250 |  | replace | STEAM / GLOBAL TOP SELLERS |
| 37 | 105.819 | 21.249 | 1275 |  | hold | — |
| 38 | 106.179 | 21.609 | 1297 |  | hold | — |
| 39 | 106.925 | 22.355 | 1341 | yes | hold | — |
| 40 | 107.694 | 23.124 | 1387 | yes | append | #1 / DEFILADE |
| 41 | 108.469 | 23.899 | 1434 |  | hold | — |
| 42 | 108.852 | 24.282 | 1457 |  | hold | — |
| 44 | 110.214 | 25.644 | 1539 |  | hold | — |
| 46 | 111.549 | 26.979 | 1619 |  | hold | — |
| 48 | 112.71 | 28.14 | 1688 | yes | replace | DEALBREAKER? |

Anchors: beat 0 = 84.57 s (frame 0); beat 21 = 96.134 s (frame 694); beat 22 = 96.908 s (frame 740); beat 23 = 97.675 s (frame 786); beat 24 = 98.447 s (frame 833); beat 32 = 103.079 s (frame 1111); beat 39 = 106.925 s (frame 1341); beat 40 = 107.694 s (frame 1387); beat 48 = 112.71 s (frame 1688).

## Verified on the encoded file (renders/Defilade-01.mp4)

- 1080×1920, H.264 yuv420p, 60 fps constant, 1,784 frames (29.739 s); AAC stereo 48 kHz.
- Audio offset vs plan: −3.3 ms (the start rounds to a whole frame).
- Frames before/after each impact, pulled from the MP4:
  - 392→393: SOME EFFECTS + shock ring on the square.
  - 693→694: the soldier is still in the air, then seated with its SOLDIERS label.
  - 739→740: VEHICLES.
  - 785→786: WEAPONS. No shake.
  - 1110→1111: the pin lands with DEFILADE / EARLY ACCESS.
  - 1274→1275: the shutter seats.
  - 1296→1297: the latch seats.
  - 1340→1341: the slit.
  - 1386→1387: the rank is hidden at 1386 and fully sharp at 1387.
  - 1687→1688: DEALBREAKER?
- Chart: the editorial fallback, because no verified chart image was supplied. No storefront, competitors or totals are shown.

## Rebuild

    node src/episode.mjs --cues inbox/Defilade-Cues.json --song-project projects/bomber --project projects/defilade --fps 60
    node src/episode-render.mjs --project projects/defilade --out renders/Defilade-01.mp4
    # stills: --stills 1386,1387 --out <dir>   draft: --fps 30
