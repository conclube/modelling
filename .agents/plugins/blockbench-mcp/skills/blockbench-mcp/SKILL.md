---
name: blockbench-mcp
description: >-
  Workflows and best practices for creating, manipulating, texturing, animating,
  visually inspecting, and verifying Bedrock .bbmodel projects via the custom
  Blockbench 5.2.4 MCP server.
---

# Blockbench MCP Skill

This workspace ships a custom Blockbench 5.2.4 Electron extension paired with the `blockbench` MCP server (`blockbench-mcp/server/index.mjs`).

## Tool Groups
- **Project**: `bb_project_create`, `bb_project_open`, `bb_project_save`, `bb_project_import_bedrock_geo`, `bb_project_import_bedrock_animations`, `bb_project_export_bedrock_geo`, `bb_project_export_bedrock_animations`, `bb_project_close`
- **Geometry**: `bb_geometry_tree`, `bb_geometry_bounds`, `bb_geometry_create_bone`, `bb_geometry_update_bone`, `bb_geometry_create_cube`, `bb_geometry_update_cube`, `bb_geometry_create_locator`, `bb_geometry_reparent`, `bb_geometry_transform`
- **Textures & UVs**: `bb_texture_load`, `bb_texture_replace` (in-place live reload preserving UUID/UV scale/bindings), `bb_texture_create`, `bb_texture_select`, `bb_texture_paint`, `bb_texture_get_uvs`, `bb_texture_set_uv`, `bb_texture_render_uv_overlay`
- **Animations**: `bb_animation_list`, `bb_animation_get`, `bb_animation_create`, `bb_animation_set_keyframe`, `bb_animation_add_marker`, `bb_animation_set_time`, `bb_animation_set_molang_vars`, `bb_animation_evaluate_pose`
- **Visual POV**: `bb_viewport_screenshot`, `bb_viewport_turnaround`, `bb_viewport_closeup_sheet` (3×2 tight anatomical close-ups: Head 3/4, Face Front, Side Profile, Torso & Flank Seam, Feet/Paws, Dorsal Spine), `bb_viewport_animation_strip`, `bb_viewport_frame_model`, `bb_viewport_set_camera`, `bb_viewport_render_gif`, `bb_viewport_window_control`
- **Verification**: `bb_verify_validator`, `bb_verify_geometry`, `bb_verify_textures_uvs`, `bb_verify_animations`, `bb_verify_visual`, `bb_verify_full_report`

## Key Conventions
- Always use `format: "bedrock"` (`meta.model_format: "bedrock"`, `meta.format_version: "5.0"`) for Bedrock entity `.bbmodel` projects.
- Always pass `keep_size: true` when loading HD or scaled textures (e.g., 256×256 PNGs mapped to 128×128 UV grids) so Blockbench never auto-rescales UVs.
- After editing geometry, textures, or animations, run `bb_viewport_turnaround`, `bb_viewport_closeup_sheet`, `bb_texture_render_uv_overlay`, and `bb_verify_full_report` to visually and structurally verify the result (never sign off on textures from a distant turnaround alone).
- Use `bb_viewport_window_control({ action: "show" })` to pop open the live Blockbench GUI whenever interactive review is helpful.
