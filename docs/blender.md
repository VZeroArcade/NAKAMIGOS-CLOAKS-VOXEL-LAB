# A studio shot in Blender

Start with an animated GLB exported by Voxel Lab. The script makes a new Blender file with the character’s original motion, a charcoal backdrop, four soft lights, and a camera that slowly moves closer. It checks the moving parts across the entire clip when framing the shot.

Use a local Blender installation with the glTF importer and Cycles enabled. Tested with Blender 4.3.2 on CPU. No extension, server, account or network connection is needed. Keep character files and renders private unless you have permission to share them.

## Make a scene and check a frame

Run from the kit root. This example assumes a 24 fps export saved as `renders/demo.glb`. Use a fresh output folder for each take so earlier renders stay intact. Set `--fps` to your export rate.

```sh
blender -b --factory-startup --python-exit-code 1 --python tools/blender_scene.py -- --input renders/demo.glb --blend renders/take01/shot.blend --png renders/take01/still.png --frame 12 --fps 24
```

Open the blend file and press Space to review the movement. The character uses individually animated mesh parts. Select a part and open the Graph Editor to edit its translation and rotation. Use the camera view and render a frame to check colors and lighting.

| Option | Effect |
| --- | --- |
| `--orbit` | Makes one full camera turn over the clip. Useful for checking clothing, props and the back of the head. |
| `--size 432x540 --samples 8` | Makes a quick, grainy lighting check. |
| `--size 1080x1920 --samples 128` | Makes a cleaner vertical render with a longer render time. |
| `--frame 0` | Opens at the first pose. Frame numbers start at zero. At 24 fps, a 72-sample export spans frames 0 through 71. |
| Omit `--png` | Saves the scene without rendering a still. |

The defaults are 864 × 1080 pixels, 32 samples, 24 fps and frame 0. Size and sample settings persist in the saved scene. The script expects a trusted, self-contained Voxel Lab GLB with vertex colors, up to 128 MiB and 7,201 frames. Each file contains one clip. For a still model, choose frame 0.

## Render the full clip

After checking the still, render the saved scene. Cycles renders each frame separately. Use the same frame rate for encoding, and even image dimensions for H.264. These commands use the saved scene’s default output folder and an installed FFmpeg build with libx264.

```sh
blender -b renders/take01/shot.blend -a
ffmpeg -framerate 24 -start_number 0 -i renders/take01/frames/shot-%04d.png -an -c:v libx264 -pix_fmt yuv420p -movflags +faststart renders/take01/shot.mp4
```

The result is a silent MP4. Keep the editable scene and individual frames for later revisions.
