# Contribute to Voxel Lab

Open an issue with the collection, ID, motion, camera, browser or Node version, and a short description of expected and observed results. Check the orbit view before reporting a trait problem. Omit wallet addresses, private files and unrelated account details.

For a change, use a branch and add a focused test with a synthetic fixture. Keep the app usable without a package installation. New motion names must work in both the browser and command line.

* `src/engine.js` builds the neutral voxel model.
* `src/motion.js` calculates poses for the different body types.
* `src/kit.js` splits the mesh into rigid parts and samples an animation timeline.
* `src/source.js` handles bounded local and remote inputs.
* `src/render.js` paints the preview and command-line frames.
* `src/glb.js` exports animated glTF nodes.
* `src/app.js` and `index.html` provide the browser controls.

Run `node --test tests/*.test.cjs`. Use a local FFmpeg installation with libx264 for the MP4 test. Rebuild the portable app with `node tools/pack.cjs`. Review both the desktop and narrow mobile layouts. Check the offline bot, an invalid ID, the permission reset on ID change, different camera angles, a paused frame and exported files.

Submit original code only. Keep artwork, third-party datasets, renders, private keys and personal identifiers out of the pull request. Explain what you tested and where further checks are needed.
