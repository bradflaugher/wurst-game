# Wurst Game

**[wurstgame.win](https://wurstgame.win/)**

<p align="center">
  <img src="docs/gameplay.gif" width="100%" alt="Wurst Game gameplay: a chunky 3D chef with an oversized toque and two-pronged BBQ fork rolling and sliding sausages across glowing charcoal grills on a floating island.">
</p>

A sizzling 3D island grilling puzzle inspired by *Stephen's Sausage Roll*, playable right in the browser at **[wurstgame.win](https://wurstgame.win)**.

Zero build step, zero external network requests, vendored Three.js, procedural WebAudio sound effects, and an exact solver powering infinite guaranteed-solvable puzzles plus a Daily Grill Challenge.

## Gameplay

- **Goal:** Cook all 4 sides (top and bottom of both halves) of every sausage to golden brown — without burning any side or knocking a sausage into the sea.
- **Chef & BBQ Fork:** Step forward/backward or swing your 2-pronged fork 90° around corners.
- **Roll vs. Slide:** Push a sausage from the side to **roll** it (flipping top & bottom). Push it end-on to **slide** it without flipping.
- **Butter Tiles:** Glossy yellow butter tiles give sausages an extra 1-tile slip without flipping — letting you break roll parity!
- **4 Difficulty Tiers + Custom Island Generator + Daily Challenge:** Bratling, Frankfurter, Kielbasa, Master Wurst, or dial in custom dimensions, sausages, grills, walls, and butter tiles.
- **3 Visual Themes:** Sausage Cove, Biergarten Dusk, and Alpine Grill.

## Controls

- **Keyboard:** `WASD` or Arrow keys to move & turn, `Q`/`E` to orbit camera 90°, `Z` to undo, `R` to reset, `H` for a solver hint, `N` for next island, `T` to switch theme, `M` to mute, `F` for fullscreen.
- **Touch / Mobile:** Swipe the island, or tap or hold a direction on the D-pad.
- **Gamepad:** Standard-mapped controllers use the D-pad or left stick to move and navigate dialogs, LB/RB to rotate, A to confirm or advance, B to go back or undo, X to reset, Y for a hint, Start for difficulty, and Select for help. In the custom generator, press A on a number to edit it, use directions to adjust it, then press A again to resume navigation.

## Running Locally & Testing

Serve the directory with any static HTTP server:

```bash
python3 -m http.server 8080
```

Run the unit & UI wiring tests with Node 22+:

```bash
node --test tests/*.test.mjs
```

## License

MIT © Brad Flaugher
