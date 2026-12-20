# NAKAMIGOS/CLOAKS VOXEL LAB

**A community animation kit for Nakamigos and CLOAKS holders, built by VZero Arcade.**

**[Open Voxel Lab in your browser](https://vzeroarcade.github.io/NAKAMIGOS-CLOAKS-VOXEL-LAB/)** · [Download the complete kit](https://github.com/VZeroArcade/NAKAMIGOS-CLOAKS-VOXEL-LAB/archive/refs/heads/main.zip) · [Agent instructions](AGENTS.md) · [Blender guide](docs/blender.md)

Give a character a wave, a running start or a dance break. Save a clip for your feed or take an animated model into Blender. Try the Workshop Bot with no account, wallet or installation.

<img src="docs/bot.png" width="275" alt="The yellow Workshop Bot mid-dance on the Voxel Lab stage">

## Start in your browser

1. [Open Voxel Lab](https://vzeroarcade.github.io/NAKAMIGOS-CLOAKS-VOXEL-LAB/). The Workshop Bot is ready to try.
2. Choose **Nakamigos** or **CLOAKS**, enter your ID (0–19999), confirm your rights and press **Load character**. If the community archive is unavailable, open **Use local PNG + metadata instead** and select your original files.
3. Choose a motion and a camera. Drag to turn the character. Pause and scrub to inspect the details.
4. Confirm your export rights. Choose **Save video** or **Animated GLB**. Keep the tab visible while recording. Video support varies by browser. Use the command below for a consistent MP4.

**Agent prompt** opens directions with the repository link and your current scene settings. Select **Copy prompt** and paste it into your coding agent. The browser app itself makes no AI calls.

For an offline copy, save [Voxel-Lab.html](Voxel-Lab.html) using GitHub’s **Download raw file** button. Open the saved file in a current desktop browser. The demo works offline. For your own character, have a local portrait and metadata ready or go online to load an ID.

## Try this with your agent

> Use https://github.com/VZeroArcade/NAKAMIGOS-CLOAKS-VOXEL-LAB and read AGENTS.md. Start with the Workshop Bot. Make a nine-second vertical clip with the showcase scene. Show me a still from the wave, save the animated GLB and MP4 locally, and tell me where they are.

For your own character, replace “the Workshop Bot” with the collection and ID. Confirm you hold that character or have permission for the requested use. Your agent needs access to local commands and files. Its usual costs and limits may apply.

## Run locally

Use a maintained Node.js release, version 20 or later. No npm installation. Run from the extracted kit folder. Choose a fresh filename for each output.

```sh
node voxel.cjs --demo --motion wave --frame 24 --out renders/wave.png
node voxel.cjs --demo --scene examples/showcase.json --out renders/showcase.glb
node voxel.cjs --demo --scene examples/showcase.json --size 1080x1920 --out renders/showcase.mp4
```

Only MP4 requires a local FFmpeg build with libx264 on PATH. The output is silent. Add your own audio in your editor. For Blender lights, a camera and an editable scene, follow the [Blender guide](docs/blender.md).

### Use your ID

Replace `YOUR_ID` with your numeric ID and choose the correct collection. Use `--authorized` only when you hold that character or have permission for the intended use. It records an instruction for this run. It does not check ownership.

```sh
node voxel.cjs --collection nakamigos --id YOUR_ID --authorized --motion wave --seconds 4 --out renders/hello.glb
node voxel.cjs --collection cloaks --id YOUR_ID --authorized --scene examples/turntable.json --out renders/turn.mp4
```

For offline use add `--png private/portrait.png --metadata private/metadata.json` to either command. See [inputs and rights](docs/rights.md). Run `node voxel.cjs --help` for all options.

| Control | Options |
| --- | --- |
| Movement | `idle`, `walk`, `run`, `jump`, `wave` |
| Dance | `disco`, `robot`, `shuffle`, `bounce`, `twist`, `running-man` |
| Camera | `hero` moves slightly, `front` stays fixed, `orbit` makes one turn |
| Wardrobe | `--color '#5de2b0'` recolors supported garments. `--cap` adds a backward cap to a full-body Ghost. |
| Formats | GLB contains animated rigid parts, VOX contains the rest pose, PNG captures one frame, MP4 renders a clip. |

Combine motions by editing a copy of [showcase.json](examples/showcase.json). Each shot plays in order. The camera covers the full clip. Use [turntable.json](examples/turntable.json) to inspect all sides. Custom scenes can be 0.25–60 seconds, up to 60 shots, at 1–60 fps. GLB contains one motion timeline without camera or audio. Walk and run play in place.

## What the model represents

Voxel Lab samples the portrait on its original 24 × 24 grid. It constructs depth, the back and the lower body using trait rules. It is an interpretation of a portrait. Rare combinations may need corrections. The importer preserves special movement for floating heads, balloons and snowmen, keeps held objects with the forearm and lets the free hand wave. A floating head uses a nod in place of a hand wave.

Review the front, sides, back, hair, eyewear, garments and props before sharing. VOX has one color per voxel. Face-specific colors and preview effects such as smoke may differ across formats. Speech and lip sync are outside this release.

## Build with us

Report a trait issue with collection, ID, motion, camera, expected behavior and what you saw. Only attach images that you have permission to share. Keep personal source files and exports outside the repository. Run `node --test tests/*.test.cjs` and `node tools/pack.cjs` after edits. [Contributor guide](CONTRIBUTING.md)

The MIT license covers VZero’s original software, including the Workshop Bot demo code. Artwork, collection identity and brand marks have separate rights. This independent project is unaffiliated with HiFo Labs. Read [rights and source credits](docs/rights.md) before use.

**PLAY | BUILD | REPEAT**
