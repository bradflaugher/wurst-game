# Wurst Game

**[wurstgame.win](https://wurstgame.win/)**

<p align="center">
  <img src="docs/gameplay.gif" width="100%" alt="Wurst Game gameplay: a chunky 3D chef in a Bavarian neckerchief rolling and sliding sausages across a brushed stainless-steel grill table in a sunny Munich meadow while tipsy lederhosen patrons and beer maids hold foamy steins.">
</p>

A sizzling 3D Bavarian Oktoberfest grilling puzzle playable right in the browser at **[wurstgame.win](https://wurstgame.win)**.

Zero build step, zero external network requests, vendored Three.js, procedural WebAudio sound effects, and a built-in solver powering verified puzzles plus a Daily Grill Challenge.

## Gameplay

- **Goal.** Sear both sides of every sausage segment to golden brown. A second sear burns a side, and a link splashes when every segment is over water.
- **Chef and BBQ fork.** Walk on floor and butter, or swing the two-pronged fork 90°. The fork reaches over hot grills and water.
- **Wurst sizes.** One-tile Cocktail Smokies roll in any direction. Two-tile Classic Bratwursts and three-tile Footlong Kielbasas roll sideways and slide end-on.
- **Butter tiles.** Links skid one extra tile when there’s room. Smokies keep the same side up for the whole skid. Longer links keep any flip from the first tile.
- **Puzzles.** Play four difficulty tiers or the Daily Challenge. Custom Grill lets you choose the island dimensions, sausage variety and count, grills, walls, and butter tiles.
- **3 Visual Themes:** Sausage Cove, Biergarten Dusk, and Alpine Grill.

## Controls

- **Keyboard:** `WASD` or Arrow keys to move & turn, `Q`/`E` to orbit camera 90°, `Z` to undo, `R` to reset, `H` for a solver hint, `N` for next island, `T` to switch theme, `M` to mute, `F` for fullscreen.
- **Touch / Mobile:** Swipe the island, or tap or hold a direction on the D-pad.
- **Gamepad:** Standard-mapped controllers use the D-pad or left stick to move and navigate dialogs, LB/RB to rotate, A to confirm or advance, B to go back or undo, X to reset, Y for a hint, Start for difficulty, and Select for help. In the custom generator, press A on a field to edit it, use directions to adjust it, then press A again to resume navigation.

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
