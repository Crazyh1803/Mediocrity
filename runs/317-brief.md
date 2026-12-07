# Plan the next milestone for the project "Mediocrity"

You are planning, not building: do not create, edit or run anything.
Split the work below into at most 12 steps for ONE milestone. If it needs more,
plan only the first milestone and end its last step's title with "(milestone 1)".
Give each step to the cheapest worker that can do it well: a tool or "ollama" costs
no tokens; "agent" (a coding agent) costs tokens, so use it for code, game logic,
build setup and anything the free workers can't do.
Don't add a final review of the whole milestone: the hub adds one itself.

## What to build
For the live background, we can remove the items we don't need (music settings, the drop items, the back button) and make the beam and people just a bit larger.

Project type: game

## Files already in the project
- Base Image.jpg
- STATE.md
- android/README.md
- android/app/build.gradle
- android/app/src/liveWallpaper/AndroidManifest.xml
- android/app/src/liveWallpaper/java/com/mediocrity/game/ZenWallpaperService.java
- android/app/src/liveWallpaper/res/values/wallpaper_flags.xml
- android/app/src/liveWallpaper/res/xml/wallpaper.xml
- android/app/src/main/AndroidManifest.xml
- android/app/src/main/java/com/mediocrity/game/MainActivity.java
- android/app/src/main/java/com/mediocrity/game/WallpaperSettingsActivity.java
- android/app/src/main/res/drawable/ic_launcher_foreground.xml
- android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml
- android/app/src/main/res/raw/lifecycle_shim.js
- android/app/src/main/res/values/strings.xml
- android/app/src/main/res/values/themes.xml
- android/app/src/main/res/values/wallpaper_flags.xml
- android/build.gradle
- android/gradle.properties
- android/gradle/wrapper/gradle-wrapper.jar
- android/gradle/wrapper/gradle-wrapper.properties
- android/gradlew
- android/gradlew.bat
- android/settings.gradle
- assets/audio/Dusty Crate Loop (Tighter Trim)_bass.m4a
- assets/audio/Dusty Crate Loop (Tighter Trim)_drums.m4a
- assets/audio/Dusty Crate Loop (Tighter Trim)_other.m4a
- assets/audio/Midnight Hangang_bass.m4a
- assets/audio/Midnight Hangang_drums.m4a
- assets/audio/Midnight Hangang_other.m4a
- assets/audio/Porch Light Glow (Gritty Vinyl)_bass.m4a
- assets/audio/Porch Light Glow (Gritty Vinyl)_drums.m4a
- assets/audio/Porch Light Glow (Gritty Vinyl)_other.m4a
- assets/audio/Seoul Loop (Tight)_bass.m4a
- assets/audio/Seoul Loop (Tight)_drums.m4a
- assets/audio/Seoul Loop (Tight)_other.m4a
- assets/generated/backdrop.json
- assets/generated/backdrop.png
- assets/generated/wood_grain.json
- assets/generated/wood_grain.png
- decisions.md
- index.html
- js/config.js
- js/crowd.js
- js/data.js
- js/hud.js
- js/input.js
- js/jukebox.js
- js/main.js
- js/music.js
- js/physics.js
- js/renderer.js
- js/scheduler.js
- js/songs.js
- js/sound.js
- notes/fun_activities.md
- notes/impact_sounds.md
- notes/menu_copy.md
- notes/mini_conversations_mundane.md
- notes/mini_conversations_whimsical.md

## Workers
- agent: a coding agent; can read and edit the project's files.
- ollama: a small local model; writes text only (names, item lists, flavor text,
  dialogue, descriptions) into one file. No code.
- blender: Blender: scene info, a preview PNG and a GLB export of a project's .blend files, headless (v0.3 step 7). For each assets/models/<name>.blend (or only `file=...`) the hub runs blender --background --factory-startup assets/models/<name>.blend --python app/tools/scripts/blender_hub.py -- info,preview,glb assets/models/<name>.glb assets/previews/<name>.png `do=` picks the actions (a comma list of info, preview, glb; all three by default). The script opens the file and never saves it. --factory-startup keeps the user's Blender add-ons and preferences out of the run.
- blender_make: Blender make: quick low-poly models from the hub's own generators, for filler and prototypes, headless (v0.4 step 6, option a). No agent, no tokens, no image needed. blender --background --factory-startup --python app/tools/scripts/generators.py -- <make> assets/models/<name>.glb assets/previews/<name>.png <seed> <size> <height> Parameters (one name=value per line): make= required: crate, rock, tree or terrain name= the file name (default: the generator's name) seed= the same seed gives the same model (default 1) size= across, in metres, 0.1-100 (default 1; terrain 20) height= terrain only: hill height in metres, 0-50 (default 2)
- blender_script: Blender script: run a project's own Blender script again with new parameters, headless (v0.4 step 6, option b). An agent writes the script once (tokens once); later runs cost nothing. blender --background --factory-startup [<file.blend>] --python <script> -- --<name>=<value> ... The script runs any Python Blender allows, so this tool is for the hub only: `hub_only` keeps the MCP server from offering it to agents even if capabilities.yaml lists them (they would get a way to run any code). The script reads its parameters after "--" (agent-kit's ak_util.args does that). Parameters (one name=value per line): script= required: a .py file inside the project (agent-written scripts go in .ai/blender/) file= a .blend inside the project to open first (optional) anything else is passed to the script as --name=value
- comfyui: ComfyUI: queue an API-format workflow on a local ComfyUI server, wait for it, and save the images (or videos, G6) in the project with a sidecar .json (v0.3 step 8). ComfyUI is a server, not a program, so this tool talks HTTP (urllib, no new dependency) instead of starting a process. The hub never starts ComfyUI: when it isn't running the tool shows as unavailable. Parameters (one name=value per line): prompt= required; goes into the text encoder feeding the sampler's "positive" input (the same rule as agent-kit's ak-comfy) workflow= the workflow's name; the project's workflows/<name>.json first, then the folders in capabilities.yaml. Default from there too seed= the sampler's seed; random if not given. With count, the images use seed, seed+1, ... count= how many images, 1-16 (default 1) out= the project folder for the images (default assets/generated) name= the file name (v0.4), so a lat
- mesh_finish: Mesh finish: turn a raw image-to-3D mesh into a game model, in Blender, headless (v0.4 step 6). For each assets/models/raw/<name>.glb (or only file=...) the hub runs blender --background --factory-startup --python app/tools/scripts/mesh_finish.py -- assets/models/raw/<name>.glb assets/models/<name>.glb assets/previews/<name>.png <tris> <tex> <voxels> The raw mesh is remeshed into an even surface, reduced to the triangle budget, UV-unwrapped, and its vertex colours are baked into one texture image. Then a GLB and a preview. Parameters (one name=value per line): file= one raw .glb inside the project (default: every .glb in assets/models/raw) tris= triangle budget, 100-200000 (default 5000) tex= texture size in pixels, 256-4096 (default 1024) voxels= remesh detail: voxels across the longest side, 50-400 (default 200)
- model3d: Model3D: a 3D model from one image, with TRELLIS.2 on the local ComfyUI server (v0.4 step 6). Shape and colours, no agent and no tokens. The image is uploaded to ComfyUI, which cuts out the background (BiRefNet), makes the shape and paints it (TRELLIS.2, the "Pixal3D & TRELLIS.2: Image to Model" template with TRELLIS.2 on), and saves a GLB with vertex colours. The raw mesh is huge (millions of triangles): mesh_finish turns it into a game model. Needs the TRELLIS.2 models in ComfyUI (see ARCHITECTURE.md). Parameters (one name=value per line): image= required: a .png, .jpg or .webp inside the project, one object on a plain background res= detail: 512, 1024 or 1536 (default 1024; 1536 needs more GPU memory) seed= random if not given; always recorded name= the file name (default: the image's name) out= the project folder for the raw .glb (default assets/models/raw) Writes <out>/<name>.glb an
- sprites: Sprites: render a 3D model from evenly spaced angles, for a 2D game, in Blender, headless (v0.4 step 6). For each assets/models/<name>.glb (or only file=..., a .glb or a .blend) the hub runs blender --background --factory-startup [<file.blend>] --python app/tools/scripts/sprites.py -- <file.glb or -> assets/sprites/<name> <name> <dirs> <size> <elevation> One orthographic camera fitted to the whole model, so every frame has the same scale; transparent background. Files: <out>/<name>/<name>_<degrees>.png, 0 being the model's front. Parameters (one name=value per line): file= one .glb or .blend inside the project (default: every .glb in assets/models) dirs= how many angles, 1-16 (default 8) size= pixels per side, 16-1024 (default 128) elevation= camera height in degrees, 0-90 (default 30; 0 is side-on, 90 top-down) out= the folder for the sprite folders (default assets/sprites)

## Recipe: a 3D model with no agent
1. comfyui: a concept image of ONE object on a plain white background,
   three-quarter view; set name=<model> and out=assets/concepts.
2. model3d: image=assets/concepts/<model>.png (after step 1).
3. mesh_finish: file=assets/models/raw/<model>.glb (after step 2).
Then sprites: file=assets/models/<model>.glb for a 2D game. For quick filler
(crate, rock, tree, terrain) use blender_make instead.

## What no agent can do
Agents and ollama write text and code only. They can't make images, speech, music,
sound or video themselves, and must not fake it (no placeholder files).
A step that needs one of these and that no worker above does: leave "worker"
out and set "needs" to one of: image_generation, 3d_model, speech, avatar_video, video_generation, music, sound_effects.
The hub then finds a tool for it, or tells the owner what is missing.

## Usual choices
- directional sprites, 8-direction sprites, rotation sprites, sprites from the model: sprites
- 3d model, 3d models, 3d prop, 3d props, 3d asset, 3d assets: model3d
- placeholder model, placeholder models, blockout, rock model, rock models, terrain mesh: blender_make
- sprite, sprites, texture, textures, concept art, icon, icons, portrait, background art, tileset, splash, illustration, ui art: comfyui
- item list, item names, flavor text, flavour text, dialogue, dialog lines, names, descriptions, lore, quest text, tooltip text, localization draft: ollama
- code, gameplay, game loop, build, script, refactor, test, tests, ui, save system, physics, network: agent

## Answer format
Reply with only a JSON list of steps, no other text. Each step is an object:
  "title":     what the step makes, a few words
  "worker":    who does it (one of the names under Workers)
  "input":     for a tool, its parameters as name=value lines (
 between
               lines); for "ollama" or "agent", the instructions
  "reason":    why this worker, one short sentence
  "after":     numbers of earlier steps it needs (1 is the first step); [] if none
  "file":      for "ollama" steps: the file to write its answer to, e.g. notes/items.md
  "task_type": for "agent" steps: code, review, docs or other
  "needs":     only when no worker listed can do the step: leave "worker" out
               and name what it needs, one of the capabilities listed
Example:
[{"title": "Crop sprites", "worker": "comfyui", "input": "prompt=five pixel-art crops, white background
count=5
out=assets/sprites",
  "reason": "images are free in ComfyUI", "after": []},
 {"title": "Inventory code", "worker": "agent", "input": "Add an inventory that holds the crops", "reason": "game logic needs an agent",
  "after": [1], "task_type": "code"}]
