---
name: aseprite-mcp
description: >-
  UV-region-locked, 3D-spatial Aseprite 1.3 texturing workflows aligned with
  Blockbench Bedrock .bbmodel entities. Covers 3D cube-net adjacency & occlusion
  inspection (ase_inspect_3d_net), atomic multi-face pixel-craft (ase_paint_net),
  orthographic 3D blueprint rendering, cross-cube 3D projection painting, crisp
  discrete palette discipline (ase_quantize), and material-aware telemetry.
---

# Aseprite MCP Skill

This workspace pairs a custom-built Aseprite 1.3 binary (`aseprite-src/build/bin/aseprite.exe`, patched for headless `ShadingInk` & Bayer-dithered `GradientInk` plus flushed persistent `--shell`) with the `aseprite` MCP server (`aseprite-mcp/server/index.mjs`, **39 tools**).

For the full V4 **Pixel-Craft & 3D-Spatial** 9-stage pipeline, 4 verified F&A 3D eye archetypes, and material-specific shading budgets, also read `.agents/skills/voxel-texturing/SKILL.md`.

## Core V4 Tools: 3D-Net Inspection & Multi-Face Pixel-Craft
1. **`ase_inspect_3d_net({ doc_id, cubes, zoom, show_occlusion, save_path })`**
   - Renders zoomed unfolded T-cross 3D cube nets with pixel gridlines, coordinate ticks, color-coded shared 3D edge adjacency bars (`cyan` N-E, `amber` N-W, `lime` N-U, `violet` N-D), and crimson diagonal-hatched 3D pixel occlusion maps (plus JSON `same_cube_edges`, `cross_cube_edges`, `occluded_pct`).
2. **`ase_paint_net({ doc_id, legend, strict_size, layer, frame, faces })`**
   - Atomically paints multiple faces of a 3D cube net in one batched RPC call with exact-dimension `strict_size` checking and shared-UV-safe `mirror_pair` mirroring (same directive syntax as `ase_paint_grid`).

## Core V3 Tools: 3D-POV Orthographic Guides & Discrete Palettes
1. **`ase_render_ortho({ doc_id, region, views, mode, fit_region, show_seams, save_path })`**
   - Renders Blockbench-aligned orthographic views (`side_right`, `top`, `front`, `bottom`, `side_left`, `back`) in `blueprint`, `textured`, or `both` mode with pixel rulers and cube-boundary seam overlays + returns exact `cube_boxes`.
2. **`ase_project_3d({ doc_id, view, region, fit_region, symmetric, depth_mode, rows, legend, strokes, snap_to_palette, layer })`**
   - Backward-maps EVERY texel `(lx, ly)` from true 3D world coords `(wx, wy, wz)` onto the orthographic canvas — eliminating UV seam cliffs across joined cubes.
3. **`ase_quantize({ doc_id, region, colors, preserve_high_contrast, layer })`**
   - Snaps all opaque pixels cleanly to the curated crisp sprite palette (default) or explicit hex list, preserving pure eye glints/pupils.

## Classic Region-Locked & Pattern Tools
- `ase_sync_bbmodel`, `ase_push_bbmodel`, `ase_region_list`, `ase_region_lock`, `ase_inspect_region`, `ase_preview`, `ase_open_gui`
- `ase_palette_ramp` (`ramps` or multi-anchor `anchors`), `ase_palette_load`, `ase_palette_swap`, `ase_palette_preview`, `ase_color_mode`
- `ase_pattern`:
  - **Base volume & rest-zone modes:** `world_countershade`, parity-free `crisp_scale_weave`, `crisp_fur_weave` (`fringe_bottom: true`), `longitudinal_gradient` (`noise: 0` default for matte keratin!).
  - **Other modes:** `scalloped_arches`, `crisp_rosettes`, `tactile_hide`, `drip_countershade`, `pebble_spots`, `painterly_rosettes`, `painterly_fur`, `layered_feathers`, `dorsal_chevrons`, `skin_folds`, `organic_countershade`, `dappled_flank`, `subtle_weave`, `hip_saddle`, `scales`, `feathers`, `fur`, `stripes`, `spots`, `rosettes`, `countershade`, `mottle`, `wood_grain`, `stone_cracks`, `metal_brushed`.
- `ase_bake_3d_shading` (`mode: "palette_step_ao"` default crisp discrete ramp AO; also `painterly_glaze`, `overlay_layer`, `ramp_step`; pass `crevice_only: true` to preserve countershading).
- `ase_paint_grid` (`blend`, `#rrggbbaa`, `darken`/`lighten`/`tint`, shared-UV mirror guard), `ase_paint_strokes`, `ase_outline` (`selective`, `solid`, `manual_aa`), `ase_shade_stroke`, `ase_gradient`, `ase_draw`, `ase_filter`, `ase_style_apply`.

## Material-Aware Verification (`ase_verify_uv`)
Accepts `style_mode: "auto" | "crisp_1x" | "hd_painterly_2x"` (`auto` selects `hd_painterly_2x` at 2× texture scale). Audits UV bounds/coverage AND material/scale-aware crispness + 3D seam continuity:
- Palette concentration: `unique_colors`, `c50_colors`, `c80_colors`, `c95_colors`
- Pixel-step histogram: `zero_delta_pct`, `tiny_delta_pct` (`1..7`), `mid_delta_pct` (`8..27`), `crisp_delta_pct` (`28..74`), `bold_delta_pct` (`75+`)
- Banding & texture balance: `avg_run_x`, `avg_run_y`, `flank_run_x`, `flank_anisotropy`, `d2_d1_ratio`, `orphan_pct`, `rest_zone_delta`
- **Material-Aware 3D Seam Continuity:** `seam_3d_audit` (`pair_count`, `mean_seam_delta`, `worst_seams`, **`same_material_pair_count`, `same_material_mean_delta`, `worst_same_material_seams`**)
- `LOW_DETAIL_FOCAL` automatically ignores keratin/paw/tooth/up/down faces and faces with `>= 45%` 3D occlusion.
- Warnings include `AIRBRUSH_BLOATED_PALETTE`, `AIRBRUSH_MUD`, `MISSING_CLUSTER_REST`, `FLAT_PLASTIC_REST_ZONE`, `NOISY_REST_ZONE`, `HORIZONTAL_BANDING`, `CHECKERBOARD_STATIC`, `POSTERIZED_PALETTE`, `LOW_DETAIL_FOCAL`, `OVERSATURATED_NATURALIST`.
