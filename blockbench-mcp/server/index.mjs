import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { BlockbenchClient } from './blockbench_process.mjs';

const client = new BlockbenchClient({
	headless: process.env.BB_MCP_HEADLESS !== '0',
	useSwiftShader: process.env.BB_MCP_SWIFTSHADER === '1',
});

function jsonText(data) {
	return {
		content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
	};
}

function imageAndJson(result) {
	const { base64_png, ...rest } = result || {};
	const content = [{ type: 'text', text: JSON.stringify(rest, null, 2) }];
	if (base64_png) {
		content.push({
			type: 'image',
			data: base64_png,
			mimeType: 'image/png',
		});
	}
	return { content };
}

function safeTool(fn) {
	return async (args) => {
		try {
			return await fn(args || {});
		} catch (err) {
			return {
				isError: true,
				content: [{ type: 'text', text: `Error: ${err?.message || String(err)}` }],
			};
		}
	};
}

const server = new McpServer({
	name: 'blockbench-mcp',
	version: '1.0.0',
});

// ========================
// Project Tools
// ========================
server.tool('bb_project_list', 'List all open Blockbench projects', {}, safeTool(async () => jsonText(await client.rpc('project.list'))));

server.tool('bb_project_info', 'Get active Blockbench project metadata and element counts', {}, safeTool(async () => jsonText(await client.rpc('project.get_info'))));

server.tool(
	'bb_project_create',
	'Create a new Blockbench project (defaults to Bedrock Entity format)',
	{
		format: z.string().optional().default('bedrock'),
		name: z.string().optional(),
		model_identifier: z.string().optional(),
		texture_width: z.number().optional(),
		texture_height: z.number().optional(),
		box_uv: z.boolean().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('project.create', args)))
);

server.tool(
	'bb_project_open',
	'Open a .bbmodel project file in Blockbench',
	{ path: z.string() },
	safeTool(async (args) => jsonText(await client.rpc('project.open_bbmodel', args)))
);

server.tool(
	'bb_project_save',
	'Save active project as a native Blockbench .bbmodel file',
	{
		path: z.string().optional(),
		name: z.string().optional(),
		embed_textures: z.boolean().optional().default(true),
		minify: z.boolean().optional().default(false),
	},
	safeTool(async (args) => jsonText(await client.rpc('project.save_bbmodel', args)))
);

server.tool(
	'bb_project_close',
	'Close active or specified Blockbench project without modal prompts',
	{ uuid: z.string().optional(), name: z.string().optional() },
	safeTool(async (args) => jsonText(await client.rpc('project.close', args)))
);

server.tool(
	'bb_project_import_bedrock_geo',
	'Import a Bedrock .geo.json model using Blockbench native Bedrock codec',
	{
		path: z.string().optional(),
		json: z.record(z.any()).optional(),
		append: z.boolean().optional(),
		identifier: z.string().optional(),
		geometry_index: z.number().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('project.import_bedrock_geo', args)))
);

server.tool(
	'bb_project_export_bedrock_geo',
	'Compile and optionally save active model as Bedrock .geo.json',
	{ path: z.string().optional(), raw: z.boolean().optional() },
	safeTool(async (args) => jsonText(await client.rpc('project.export_bedrock_geo', args)))
);

server.tool(
	'bb_project_import_bedrock_animations',
	'Import a Bedrock .animation.json file into the active project',
	{
		path: z.string().optional(),
		content: z.string().optional(),
		filter: z.array(z.string()).optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('project.import_bedrock_animations', args)))
);

server.tool(
	'bb_project_export_bedrock_animations',
	'Compile and optionally save active animations as Bedrock .animation.json',
	{ path: z.string().optional(), names: z.array(z.string()).optional() },
	safeTool(async (args) => jsonText(await client.rpc('project.export_bedrock_animations', args)))
);

server.tool(
	'bb_project_set_mode',
	'Switch Blockbench editor mode (edit, paint, animate, display)',
	{ mode: z.enum(['edit', 'paint', 'animate', 'display']) },
	safeTool(async (args) => jsonText(await client.rpc('project.set_mode', args)))
);

server.tool('bb_project_undo', 'Undo last action in active project', {}, safeTool(async () => jsonText(await client.rpc('project.undo'))));
server.tool('bb_project_redo', 'Redo last undone action in active project', {}, safeTool(async () => jsonText(await client.rpc('project.redo'))));

// ========================
// Geometry Tools
// ========================
server.tool('bb_geometry_tree', 'Get full bone/cube/locator outliner hierarchy', {}, safeTool(async () => jsonText(await client.rpc('geometry.get_tree'))));
server.tool('bb_geometry_bounds', 'Compute world-space AABB and bounding sphere for the model and per bone', {}, safeTool(async () => jsonText(await client.rpc('geometry.get_bounds'))));

server.tool(
	'bb_geometry_create_bone',
	'Create a new bone (Group) in the outliner',
	{
		name: z.string(),
		parent: z.string().optional(),
		origin: z.array(z.number()).length(3).optional(),
		rotation: z.array(z.number()).length(3).optional(),
		mirror_uv: z.boolean().optional(),
		visibility: z.boolean().optional(),
		bedrock_binding: z.string().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('geometry.create_bone', args)))
);

server.tool(
	'bb_geometry_update_bone',
	'Update an existing bone pivot, rotation, name, or visibility',
	{
		target: z.string(),
		new_name: z.string().optional(),
		origin: z.array(z.number()).length(3).optional(),
		rotation: z.array(z.number()).length(3).optional(),
		mirror_uv: z.boolean().optional(),
		visibility: z.boolean().optional(),
		bedrock_binding: z.string().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('geometry.update_bone', args)))
);

server.tool(
	'bb_geometry_delete_bone',
	'Delete a bone from the outliner',
	{ target: z.string(), delete_children: z.boolean().optional().default(true) },
	safeTool(async (args) => jsonText(await client.rpc('geometry.delete_bone', args)))
);

server.tool(
	'bb_geometry_create_cube',
	'Create a new cube attached to a bone',
	{
		name: z.string().optional(),
		parent: z.string().optional(),
		from: z.array(z.number()).length(3),
		to: z.array(z.number()).length(3),
		origin: z.array(z.number()).length(3).optional(),
		rotation: z.array(z.number()).length(3).optional(),
		inflate: z.number().optional(),
		box_uv: z.boolean().optional(),
		uv_offset: z.array(z.number()).length(2).optional(),
		mirror_uv: z.boolean().optional(),
		faces: z.record(z.any()).optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('geometry.create_cube', args)))
);

server.tool(
	'bb_geometry_update_cube',
	'Update cube bounds, pivot, rotation, inflate, UV, or visibility',
	{
		target: z.string(),
		new_name: z.string().optional(),
		from: z.array(z.number()).length(3).optional(),
		to: z.array(z.number()).length(3).optional(),
		origin: z.array(z.number()).length(3).optional(),
		rotation: z.array(z.number()).length(3).optional(),
		inflate: z.number().optional(),
		box_uv: z.boolean().optional(),
		uv_offset: z.array(z.number()).length(2).optional(),
		mirror_uv: z.boolean().optional(),
		visibility: z.boolean().optional(),
		faces: z.record(z.any()).optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('geometry.update_cube', args)))
);

server.tool(
	'bb_geometry_delete_cube',
	'Delete a cube or element from the outliner',
	{ target: z.string() },
	safeTool(async (args) => jsonText(await client.rpc('geometry.delete_cube', args)))
);

server.tool(
	'bb_geometry_create_locator',
	'Create a Bedrock locator node under a bone',
	{
		name: z.string(),
		parent: z.string().optional(),
		position: z.array(z.number()).length(3).optional(),
		rotation: z.array(z.number()).length(3).optional(),
		ignore_inherited_scale: z.boolean().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('geometry.create_locator', args)))
);

server.tool(
	'bb_geometry_reparent',
	'Reparent a bone or element to another bone (or root)',
	{ target: z.string(), parent: z.string() },
	safeTool(async (args) => jsonText(await client.rpc('geometry.reparent', args)))
);

server.tool(
	'bb_geometry_transform',
	'Translate and/or rotate one or more bones or elements',
	{
		target: z.string().optional(),
		targets: z.array(z.string()).optional(),
		translate: z.array(z.number()).length(3).optional(),
		rotate: z.array(z.number()).length(3).optional(),
		recursive: z.boolean().optional().default(true),
	},
	safeTool(async (args) => jsonText(await client.rpc('geometry.transform', args)))
);

// ========================
// Texture & UV Tools
// ========================
server.tool('bb_texture_list', 'List all textures in active project', {}, safeTool(async () => jsonText(await client.rpc('texture.list'))));

server.tool(
	'bb_texture_info',
	'Get detailed texture dimensions, UV grid size, and pixel alpha statistics',
	{ target: z.string().optional() },
	safeTool(async (args) => jsonText(await client.rpc('texture.get_info', args)))
);

server.tool(
	'bb_texture_load',
	'Load a PNG texture from disk (or base64) into the project preserving UV scale (keep_size=true by default)',
	{
		path: z.string().optional(),
		base64: z.string().optional(),
		name: z.string().optional(),
		keep_size: z.boolean().optional().default(true),
		render_mode: z.string().optional(),
		select: z.boolean().optional().default(false),
		apply_to_all: z.boolean().optional().default(false),
		folder: z.string().optional(),
		group: z.string().optional(),
	},
	safeTool(async (args) => {
		const method = args.path ? 'texture.load_file' : 'texture.load_base64';
		return jsonText(await client.rpc(method, args));
	})
);

server.tool(
	'bb_texture_replace',
	'Live-reload an existing texture in-place from a PNG file, base64, or data_url while preserving UUID, UV scale, render_mode, and cube bindings',
	{
		target: z.string().optional(),
		path: z.string().optional(),
		base64: z.string().optional(),
		data_url: z.string().optional(),
		keep_size: z.boolean().optional().default(true),
	},
	safeTool(async (args) => jsonText(await client.rpc('texture.replace', args)))
);

server.tool(
	'bb_texture_create',
	'Create a blank or solid-color texture',
	{
		name: z.string().optional().default('texture.png'),
		width: z.number().optional(),
		height: z.number().optional(),
		fill_color: z.string().optional(),
		keep_size: z.boolean().optional().default(true),
		select: z.boolean().optional().default(true),
		apply_to_all: z.boolean().optional().default(true),
	},
	safeTool(async (args) => jsonText(await client.rpc('texture.create_blank', args)))
);

server.tool(
	'bb_texture_select',
	'Select the active default texture in the project',
	{ target: z.string() },
	safeTool(async (args) => jsonText(await client.rpc('texture.select', args)))
);

server.tool(
	'bb_texture_update',
	'Update texture name, render_mode, visibility, or UV dimensions',
	{
		target: z.string(),
		new_name: z.string().optional(),
		render_mode: z.string().optional(),
		visible: z.boolean().optional(),
		uv_width: z.number().optional(),
		uv_height: z.number().optional(),
		folder: z.string().optional(),
		group: z.string().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('texture.update', args)))
);

server.tool(
	'bb_texture_reorder',
	'Reorder textures in the project',
	{ order: z.array(z.string()) },
	safeTool(async (args) => jsonText(await client.rpc('texture.reorder', args)))
);

server.tool(
	'bb_texture_delete',
	'Delete a texture from the project',
	{ target: z.string() },
	safeTool(async (args) => jsonText(await client.rpc('texture.delete', args)))
);

server.tool(
	'bb_texture_paint',
	'Apply pixel-level 2D paint operations (clear, fill_rect, pixel, pixels, line) to a texture',
	{
		target: z.string().optional(),
		ops: z.array(z.record(z.any())),
	},
	safeTool(async (args) => jsonText(await client.rpc('texture.paint', args)))
);

server.tool(
	'bb_texture_get_uvs',
	'Inspect box UV offsets and per-face UV rectangles for one or all cubes',
	{ target: z.string().optional() },
	safeTool(async (args) => jsonText(await client.rpc('texture.get_uvs', args)))
);

server.tool(
	'bb_texture_set_uv',
	'Set box UV offset/mirror or per-face UV rectangles on a cube',
	{
		target: z.string(),
		box_uv: z.boolean().optional(),
		uv_offset: z.array(z.number()).length(2).optional(),
		mirror_uv: z.boolean().optional(),
		faces: z.record(z.any()).optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('texture.set_uv', args)))
);

server.tool(
	'bb_texture_render_uv_overlay',
	'Render color-coded UV islands overlaid on the texture as an inspectable PNG image',
	{
		target: z.string().optional(),
		size: z.number().optional().default(768),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => imageAndJson(await client.rpc('texture.render_uv_overlay', args)))
);

// ========================
// Animation Tools
// ========================
server.tool('bb_animation_list', 'List all animations in active project', {}, safeTool(async () => jsonText(await client.rpc('animation.list'))));

server.tool(
	'bb_animation_get',
	'Get full animation metadata, bone tracks, keyframes, Molang expressions, and markers',
	{ target: z.string().optional() },
	safeTool(async (args) => jsonText(await client.rpc('animation.get', args)))
);

server.tool(
	'bb_animation_create',
	'Create a new Bedrock animation clip',
	{
		name: z.string(),
		loop: z.enum(['once', 'loop', 'hold']).optional().default('once'),
		length: z.number().optional().default(1.0),
		snapping: z.number().optional().default(24),
		override: z.boolean().optional(),
		select: z.boolean().optional().default(true),
	},
	safeTool(async (args) => jsonText(await client.rpc('animation.create', args)))
);

server.tool(
	'bb_animation_update',
	'Update animation properties (name, loop mode, length, snapping)',
	{
		target: z.string(),
		new_name: z.string().optional(),
		loop: z.enum(['once', 'loop', 'hold']).optional(),
		length: z.number().optional(),
		snapping: z.number().optional(),
		override: z.boolean().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('animation.update', args)))
);

server.tool(
	'bb_animation_delete',
	'Delete an animation clip',
	{ target: z.string() },
	safeTool(async (args) => jsonText(await client.rpc('animation.delete', args)))
);

server.tool(
	'bb_animation_select',
	'Select an animation and optionally switch to Animate mode',
	{ target: z.string(), enter_animate_mode: z.boolean().optional().default(true) },
	safeTool(async (args) => jsonText(await client.rpc('animation.select', args)))
);

server.tool(
	'bb_animation_set_keyframe',
	'Add a keyframe (numeric or Molang expression) to a bone channel or effects track',
	{
		animation: z.string(),
		bone: z.string(),
		channel: z.enum(['rotation', 'position', 'scale', 'sound', 'particle', 'timeline']),
		time: z.number(),
		interpolation: z.enum(['linear', 'catmullrom', 'bezier', 'step']).optional().default('linear'),
		value: z.union([z.array(z.union([z.number(), z.string()])), z.number(), z.string()]).optional(),
		data_points: z.array(z.record(z.any())).optional(),
		uniform: z.boolean().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('animation.set_keyframe', args)))
);

server.tool(
	'bb_animation_delete_keyframe',
	'Delete a keyframe by UUID from an animation',
	{ animation: z.string(), uuid: z.string() },
	safeTool(async (args) => jsonText(await client.rpc('animation.delete_keyframe', args)))
);

server.tool(
	'bb_animation_add_marker',
	'Add a timeline marker (e.g., action_delay hit frame) to an animation',
	{
		animation: z.string(),
		time: z.number(),
		name: z.string(),
		color: z.number().optional().default(0),
	},
	safeTool(async (args) => jsonText(await client.rpc('animation.add_marker', args)))
);

server.tool(
	'bb_animation_set_time',
	'Scrub the animation timeline to a specific timestamp and update the 3D pose',
	{ animation: z.string().optional(), time: z.number() },
	safeTool(async (args) => jsonText(await client.rpc('animation.set_time', args)))
);

server.tool(
	'bb_animation_set_molang_vars',
	'Set Molang placeholder variables (e.g., query.is_in_water = 1)',
	{
		text: z.string().optional(),
		vars: z.record(z.union([z.number(), z.string()])).optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('animation.set_molang_vars', args)))
);

server.tool(
	'bb_animation_evaluate_pose',
	'Evaluate all bone local/world transforms and Molang expressions at timestamp t',
	{
		animation: z.string(),
		time: z.number(),
		include_bones: z.boolean().optional().default(true),
		restore_pose: z.boolean().optional().default(true),
	},
	safeTool(async (args) => jsonText(await client.rpc('animation.evaluate_pose', args)))
);

// ========================
// Viewport / Visual Tools
// ========================
server.tool(
	'bb_viewport_set_camera',
	'Position the 3D viewport camera manually or via preset',
	{
		preset: z.enum(['front', 'back', 'left', 'right', 'top', 'bottom', 'iso_front_right', 'iso_front_left', 'iso_back_right', 'iso_back_left', 'initial']).optional(),
		position: z.array(z.number()).length(3).optional(),
		target: z.array(z.number()).length(3).optional(),
		projection: z.enum(['perspective', 'orthographic']).optional(),
		fov: z.number().optional(),
		zoom: z.number().optional(),
		padding: z.number().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('viewport.set_camera', args)))
);

server.tool(
	'bb_viewport_frame_model',
	'Auto-frame the active model AABB in the 3D viewport',
	{
		yaw: z.number().optional().default(35),
		pitch: z.number().optional().default(20),
		padding: z.number().optional().default(1.25),
	},
	safeTool(async (args) => jsonText(await client.rpc('viewport.frame_model', args)))
);

server.tool(
	'bb_viewport_set_display',
	'Toggle viewport shading, view_mode, or gizmos',
	{
		shading: z.boolean().optional(),
		view_mode: z.string().optional(),
		show_gizmos: z.boolean().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('viewport.set_display', args)))
);

server.tool(
	'bb_viewport_screenshot',
	'Render a clean framed PNG screenshot of the 3D model and return it visually',
	{
		width: z.number().optional().default(640),
		height: z.number().optional().default(480),
		yaw: z.number().optional().default(35),
		pitch: z.number().optional().default(20),
		padding: z.number().optional().default(1.25),
		transparent: z.boolean().optional().default(false),
		background: z.string().optional(),
		show_gizmos: z.boolean().optional().default(false),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => imageAndJson(await client.rpc('viewport.screenshot', args)))
);

server.tool(
	'bb_viewport_turnaround',
	'Render a labeled 4-view or 6-view auto-framed turnaround contact sheet PNG',
	{
		views: z.number().optional().default(4),
		cell_width: z.number().optional().default(480),
		cell_height: z.number().optional().default(360),
		padding: z.number().optional().default(1.2),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => imageAndJson(await client.rpc('viewport.render_turnaround', args)))
);

server.tool(
	'bb_viewport_closeup_sheet',
	'Render a labeled sheet (cols up to 4) of tight anatomical close-up 3D shots with optional per-shot cube isolation and animation pose (e.g., open mouth)',
	{
		cell_width: z.number().optional().default(420),
		cell_height: z.number().optional().default(340),
		cols: z.number().int().min(1).max(4).optional().default(3),
		shots: z.array(z.object({
			label: z.string(),
			cubes: z.array(z.string()),
			yaw: z.number(),
			pitch: z.number(),
			padding: z.number().optional().default(1.05),
			isolate_cubes: z.boolean().optional().default(false),
			animation: z.string().optional(),
			time: z.number().optional(),
		})).optional(),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => imageAndJson(await client.rpc('viewport.render_closeup_sheet', args)))
);

server.tool(
	'bb_viewport_animation_strip',
	'Render a labeled horizontal animation keyframe strip PNG across sampled timestamps',
	{
		animation: z.string().optional(),
		frames: z.number().optional().default(5),
		cell_width: z.number().optional().default(320),
		cell_height: z.number().optional().default(280),
		yaw: z.number().optional().default(55),
		pitch: z.number().optional().default(18),
		padding: z.number().optional().default(1.2),
		restore_pose: z.boolean().optional().default(true),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => imageAndJson(await client.rpc('viewport.render_animation_strip', args)))
);

server.tool(
	'bb_viewport_render_gif',
	'Export a turntable or animation GIF/APNG via Blockbench Screencam',
	{
		format: z.enum(['gif', 'apng']).optional().default('gif'),
		length_mode: z.enum(['turntable', 'animation', 'seconds', 'frames']).optional().default('turntable'),
		animation: z.string().optional(),
		length: z.number().optional().default(2),
		fps: z.number().optional().default(12),
		width: z.number().optional().default(384),
		height: z.number().optional().default(384),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc('viewport.render_gif', args, 120000)))
);

server.tool(
	'bb_viewport_window_control',
	'Show, hide, resize, or inspect the live custom Blockbench GUI window',
	{
		action: z.enum(['show', 'hide', 'resize', 'info']),
		width: z.number().optional(),
		height: z.number().optional(),
	},
	safeTool(async (args) => jsonText(await client.rpc(`window.${args.action}`, args)))
);

// ========================
// Verification Tools
// ========================
server.tool('bb_verify_validator', 'Run Blockbench native Validator checks synchronously', {}, safeTool(async () => jsonText(await client.rpc('verify.native_validator'))));

server.tool(
	'bb_verify_geometry',
	'Deep geometry audit (hierarchy, NaN, zero sizes, duplicates, optional reference .geo.json round-trip diff)',
	{ reference_geo_path: z.string().optional() },
	safeTool(async (args) => jsonText(await client.rpc('verify.geometry', args)))
);

server.tool('bb_verify_textures_uvs', 'Audit loaded textures, HD UV scale ratios, UV out-of-bounds, and transparent faces', {}, safeTool(async () => jsonText(await client.rpc('verify.textures_and_uvs'))));

server.tool('bb_verify_animations', 'Audit orphan bone tracks, durations, and evaluate Molang across sampled timestamps', {}, safeTool(async () => jsonText(await client.rpc('verify.animations'))));

server.tool('bb_verify_visual', 'Render rest & animated frames to check silhouette coverage, clipping, missing textures, and motion delta', {}, safeTool(async () => jsonText(await client.rpc('verify.visual'))));

server.tool(
	'bb_verify_full_report',
	'Run all 5 verification suites (validator, geometry, textures/UVs, animations, visual) and return a scorecard',
	{ reference_geo_path: z.string().optional() },
	safeTool(async (args) => jsonText(await client.rpc('verify.full_report', args, 120000)))
);

const transport = new StdioServerTransport();
await server.connect(transport);

const shutdown = async () => {
	await client.close();
	process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.stdin.on('close', shutdown);
