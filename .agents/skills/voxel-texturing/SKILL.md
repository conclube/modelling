---
name: voxel-texturing
description: >-
  Artist-first V6 pixel-craft pipeline for Blockbench Bedrock .bbmodel and
  Minecraft-style voxel entities using aseprite-mcp and blockbench-mcp.
  Enforces zero procedural noise crutches, zero flat 1-color faces or flat
  single-color coat walls (LAZY_FLAT_FACE, FLAT_BACKGROUND_WALL), zero
  horizontal spreadsheet rows (UNIFORM_ROW_BANDING), connected organic
  clusters (no 1px diagonal checkerboard), and 560x480 macro close-up +
  12-angle full-orbit + isolated-part + open-mouth 3D inspection.
---

# Voxel Model Texturing & Shading Skill (V6: True Pixel Artistry & Macro Inspection)

Produces voxel entity textures built the way real Fossils & Archeology Revival artists build them: **every single unique UV face of every body part** hand-painted with intentional **hue + brightness + saturation form shading**, **multi-tone shaded base coats (never a flat 1-color wall)**, **true connected clusters (never 1px diagonal checkerboard or horizontal spreadsheet rows)**, 360° edge-wrapping details, anatomical interiors, and verified at **macro close-up zoom (`560×480`)** alongside 12-angle full-orbit, polar, inner sides, and open-mouth animation poses.

References:
- [Art Principles, 14-Species Forensics, 4 Eye Archetypes & Material Budgets](./references/art_principles_and_study.md)
- [5 Biological & Material Archetype Cookbooks](./references/archetype_cookbooks.md)
- [Style Modes, Telemetry Gates & Proportional Craft Recipes](./references/style_recipes.md)

---

## The 8 Non-Negotiable V6 Laws

1. **Zero Algorithmic Shading & Zero Flat 1-Color Fills on Final Surfaces.**
   Never finish visible or animatable faces with `ase_pattern`, `ase_bake_3d_shading`, or `ase_draw({ fill_region: true })`. Paint **100% of unique UV faces** modularly part-by-part via `ase_paint_net({ strict_size: true })`.
2. **Every Body Part — All 6 Faces (`north`, `south`, `east`, `west`, `up`, `down`).**
   Never paint only hero faces prominent in side/3/4 thumbnails! Explicitly author inner legs (`west`), limb fronts/backs (`north`/`south`), ear backs (`south`), cheek ruff backs/sides, inner/back saber fangs, frill backs & beveled crimson thickness edges, top brow/snout stripes, **mouth interiors (`beak:down`/`beakbottom:up`/`head2:down`/`jaw1:up`)**, chin undersides, and **paw pads / sole pads (`down`)**.
   - **Critical `mirror_pair` rule:** On paired left/right limb or horn cubes (`leftHorn1`, `upperarmR`, `upperlegR`, `teethR`, `poofsR`), `mirror_pair: true` mirrors **left ↔ right**, NOT outer ↔ inner side! Always author **both `east` and `west`** explicitly.
3. **True Hue + Brightness + Saturation Form Shading (No Monochrome Ladders).**
   - Horns: warm-umber root sheath (`H24°`) at the **skull socket** → cool dusty rose-mauve keratin (`H6–10°`, ~18° hue shift!).
   - Dark beaks: 5-tone slate shifting ~13° warmer toward highlights (`H17° → H30°`).
   - Golden mammal coats: shadows deep chestnut (`H30–32°`) → midtones gold (`H34–40°`) → cream highlights yellower AND more saturated (`H43–46°`, `S47% → 100%`).
   - Saber fangs: rosy-taupe gumline (`H21°`) → front-lit / back-shaded directional yellow-ivory (`H50°`, ~29° hue shift!).
4. **Inspect the 3D Net Before Painting (`ase_inspect_3d_net`).**
   Verify exact `rect.w × rect.h`, `same_cube_edges` (`north:left ↔ east:right`, horn root/tip socket direction!), shared overlapping UVs (`frillL/R`, `earR/L`, `handR/L`/`footR/L`), and crimson-hatched 3D occlusion maps.
5. **560×480 Macro Limb/Flank Close-Ups + 12-Angle Full-Orbit + 12-Shot Isolated/Open-Mouth 3D Inspection (`bb_viewport_closeup_sheet`).**
   Never sign off on small `340×280` tiles alone — small thumbnails hide flat coat walls and horizontal ruler stripes! Always inspect:
   - **4-shot Macro Close-Up sheet (`cols: 2, cell_width: 560, cell_height: 480`):** tight 1:1 limb, shoulder, thigh/shin, flank, rump/tail, and dorsal-spine crops side-by-side against reference.
   - **12-angle full-body sheet (`cols: 4`):** `0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°`, Top-Down (`+85°`), Bottom-Up (`-85°`), Front-Low (`-18°`), Back-High (`+42°`).
   - **12-shot per-body-part isolated & posed sheet (`isolate_cubes: true`, `animation` + `time`):** Head 3/4, Face Front, Head Top-Down, **Open Mouth** (find exact peak jaw-open keyframe first!), Frill/Head Back `180°`, Frill Edge/Inner Fangs, Forelimb Outer/Front, Forelimb Back/Inner, Foot/Paw Bottom `-82°`, Hindlimb Outer/Back, Belly & Chin Bottom `-80°`, Tail & Rump.
   - **All-Faces Zoomed Audit** covering outer/inner limbs, flanks, dorsal backs, and hidden faces alongside hero faces.
6. **Zero Flat Faces, Zero Flat Background Walls & Zero Horizontal Spreadsheet Rows.**
   Run `ase_verify_uv({ doc_id, style_mode })` and inspect:
   - `flat_1color_face_count === 0` (`LAZY_FLAT_FACE`)
   - `dominant_color_faces === []` (`FLAT_BACKGROUND_WALL`: flags visible faces `>=24px`, `occ < 75%` where 1 flat color covers `>48%`, or `>58%` on calm `up`/`frill*:south` faces)
   - `horizontal_stripe_faces === []` (`UNIFORM_ROW_BANDING`: flags side faces `rw >= 5, rh >= 4` where `hSame > 42%` [or `>52%` on narrow banded/bib faces `rw <= 5` / `chest:north`] and `hSame > vSame * 1.35`)
   - `oob === 0`, and check `mean_face_hue_span` / `mean_face_val_span` / `zero_delta_pct`.
7. **Anti-Autoregressive-Row-Trap Craft (No Flat Coat Walls, No Horizontal Rulers, No 1px Checkerboard).**
   When hand-typing ASCII grids row-by-row left-to-right, NEVER slip into `'222222'` flat backdrops, `'1111/2222/3333'` horizontal ruler gradients, `'dd'` square stamps, OR `0d1d2d` 1px diagonal checkerboard!
   - **Mammal Fur & Rosettes:** Paint a 5-to-7-step shaded base coat (cinnamon-russet dorsal → tawny → savanna gold → honey → sunlit cream) with **connected 3×3 open `C`/`J`/`L` rosette clusters** wrapping warm fur centers, breathing 2–3px fur pockets between icons, and crisp notched tiger bars on legs/cheek ruffs (keep floating unused mane/collar cards transparent).
   - **Pachyderm / Dinosaur Hide:** Paint **vertical-diagonal leathery skin folds**, a **sweeping curved muscular haunch shadow** on outer thighs, **grounded warm-taupe lower flanks** (save pale cream `B/C` strictly for `:down` belly undersides!), and **intentional seated dark osteoderm pits** nestled inside folds — never random lone squares on smooth shins!
8. **Verify Exact Outer vs Inner Face Orientation via `ase_inspect_3d_net`.**
   On Bedrock mirrored limbs, left-side cubes (`leftThigh`, `leftUpperArm`, `leftLeg`, `leftLowerArm`) often expose **`:west` as the outer visible face (`occ=0–15%`, `lx=0=south/back, lx=w-1=north/front`)** and `:east` as the occluded inner face, whereas right-side cubes (`upperarmR`, `upperlegR`) expose **`:east` as outer (`occ=0%`)**. Never assume `:east` is always outer!

---

## Modular Part-by-Part Authoring Workflow
Organize every creature as clean, readable part modules under a species folder (e.g. `scripts/<species>/`):
1. `palette.mjs` — hue-shifted ramps + `LEGEND` + `MASTER_PALETTE`.
2. `head_*.mjs` — head, eyes (using the 4 verified F&A 3D eye archetypes), snout/beak, nose, ears, cheek ruffs, fangs, **and open-mouth upper palate + lower jaw/tongue/teeth**.
3. `display_horns.mjs` / `torso_belly_tail.mjs` — frill/crest/sail (front, calm mottled back, glowing beveled thickness edges), horns (root sheath at skull socket!), torso/neck/tail (countershading, dapples/rosettes, spine-darkened backs, dappled/3-tone curved bellies), and alpha-cutout mane/feather cards.
4. `limbs_feet.mjs` — **all 4 vertical sides** of upper/lower limbs wrapping markings 360°, shaded tops/undersides, and foot soles / cat paw pads.
5. Render 12-angle + 12-part isolated/open-mouth + all-faces zoomed sheets → inspect every single panel via `read_file` → patch spotted defects directly in the responsible part module → re-render until every angle holds up cleanly.
