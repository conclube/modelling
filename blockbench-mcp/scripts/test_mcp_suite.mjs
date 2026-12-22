import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.resolve(__dirname, '../server/index.mjs');
const outDir = path.resolve(__dirname, '../.test-output');
fs.mkdirSync(outDir, { recursive: true });

function parseToolResult(res) {
	assert.ok(!res.isError, `Tool returned error: ${JSON.stringify(res.content)}`);
	const textBlock = res.content.find((c) => c.type === 'text');
	assert.ok(textBlock, 'Missing text block in tool result');
	return {
		data: JSON.parse(textBlock.text),
		image: res.content.find((c) => c.type === 'image') || null,
	};
}

const transport = new StdioClientTransport({
	command: 'node',
	args: [serverPath],
	env: { ...process.env, BB_MCP_HEADLESS: '1' },
});

const client = new Client({ name: 'test-mcp-suite', version: '1.0.0' }, { capabilities: {} });

try {
	await client.connect(transport);
	const { tools } = await client.listTools();
	console.log(`Connected! Discovered ${tools.length} MCP tools.`);
	assert.ok(tools.length >= 35, `Expected >=35 tools, got ${tools.length}`);

	// 1. Create Bedrock project
	const created = parseToolResult(
		await client.callTool({
			name: 'bb_project_create',
			arguments: {
				format: 'bedrock',
				name: 'smoke_dino',
				model_identifier: 'smoke_dino',
				texture_width: 64,
				texture_height: 64,
				box_uv: true,
			},
		})
	);
	assert.equal(created.data.format, 'bedrock');
	assert.equal(created.data.texture_width, 64);

	// 2. Geometry: bones, cubes, locator
	await client.callTool({
		name: 'bb_geometry_create_bone',
		arguments: { name: 'body', origin: [0, 8, 0] },
	});
	await client.callTool({
		name: 'bb_geometry_create_cube',
		arguments: { name: 'torso', parent: 'body', from: [-4, 4, -6], to: [4, 12, 6], uv_offset: [0, 0] },
	});
	await client.callTool({
		name: 'bb_geometry_create_bone',
		arguments: { name: 'head', parent: 'body', origin: [0, 10, -6] },
	});
	await client.callTool({
		name: 'bb_geometry_create_cube',
		arguments: { name: 'skull', parent: 'head', from: [-3, 8, -12], to: [3, 14, -6], uv_offset: [0, 20] },
	});
	await client.callTool({
		name: 'bb_geometry_create_locator',
		arguments: { name: 'mouth', parent: 'head', position: [0, 9, -12] },
	});

	const tree = parseToolResult(await client.callTool({ name: 'bb_geometry_tree', arguments: {} }));
	assert.equal(tree.data.bones, 2);
	assert.equal(tree.data.cubes, 2);

	// 3. Texture create & paint & UV overlay
	await client.callTool({
		name: 'bb_texture_create',
		arguments: { name: 'smoke_dino.png', width: 64, height: 64, fill_color: '#3f7d4c', select: true, apply_to_all: true },
	});
	await client.callTool({
		name: 'bb_texture_paint',
		arguments: {
			target: 'smoke_dino.png',
			ops: [
				{ type: 'fill_rect', x: 0, y: 20, w: 24, h: 16, color: '#5fa052' },
				{ type: 'fill_rect', x: 7, y: 27, w: 2, h: 2, color: '#facc15' },
			],
		},
	});
	const uvOverlay = parseToolResult(
		await client.callTool({
			name: 'bb_texture_render_uv_overlay',
			arguments: { size: 512, save_path: path.join(outDir, 'smoke_uv.png') },
		})
	);
	assert.ok(uvOverlay.image && uvOverlay.image.mimeType === 'image/png', 'UV overlay must return image/png');

	// 4. Animation + Molang keyframes + pose evaluation
	await client.callTool({
		name: 'bb_animation_create',
		arguments: { name: 'animation.smoke_dino.nod', loop: 'loop', length: 2.0 },
	});
	await client.callTool({
		name: 'bb_animation_set_keyframe',
		arguments: { animation: 'animation.smoke_dino.nod', bone: 'head', channel: 'rotation', time: 0, value: ['math.sin(query.anim_time*180)*15', 0, 0] },
	});
	await client.callTool({
		name: 'bb_animation_set_keyframe',
		arguments: { animation: 'animation.smoke_dino.nod', bone: 'head', channel: 'rotation', time: 1.0, value: [25, 0, 0] },
	});
	await client.callTool({
		name: 'bb_animation_set_keyframe',
		arguments: { animation: 'animation.smoke_dino.nod', bone: 'head', channel: 'rotation', time: 2.0, value: [0, 0, 0] },
	});
	await client.callTool({
		name: 'bb_animation_add_marker',
		arguments: { animation: 'animation.smoke_dino.nod', time: 1.0, name: 'action_delay' },
	});
	const pose = parseToolResult(
		await client.callTool({
			name: 'bb_animation_evaluate_pose',
			arguments: { animation: 'animation.smoke_dino.nod', time: 1.0 },
		})
	);
	assert.equal(pose.data.nan_bones, 0);

	// 5. Visual renders (screenshot, turnaround, animation strip)
	const shot = parseToolResult(
		await client.callTool({
			name: 'bb_viewport_screenshot',
			arguments: { width: 512, height: 384, save_path: path.join(outDir, 'smoke_shot.png') },
		})
	);
	assert.ok(shot.image, 'Screenshot must return image');

	const turnaround = parseToolResult(
		await client.callTool({
			name: 'bb_viewport_turnaround',
			arguments: { views: 4, save_path: path.join(outDir, 'smoke_turnaround.png') },
		})
	);
	assert.ok(turnaround.image, 'Turnaround must return image');

	const strip = parseToolResult(
		await client.callTool({
			name: 'bb_viewport_animation_strip',
			arguments: { animation: 'animation.smoke_dino.nod', frames: 5, save_path: path.join(outDir, 'smoke_anim.png') },
		})
	);
	assert.ok(strip.image, 'Animation strip must return image');

	// 6. Verify full report
	const report = parseToolResult(await client.callTool({ name: 'bb_verify_full_report', arguments: {} }));
	console.log('Full report status:', report.data.status, 'coverage:', report.data.visual.coverage_pct, '% motion delta:', report.data.visual.anim_motion_delta_pct, '%');
	assert.notEqual(report.data.status, 'fail', `Full report failed: ${JSON.stringify(report.data)}`);

	// 7. Save & reload .bbmodel
	const bbPath = path.join(outDir, 'smoke_dino.bbmodel');
	await client.callTool({ name: 'bb_project_save', arguments: { path: bbPath, embed_textures: true } });
	await client.callTool({ name: 'bb_project_close', arguments: {} });
	const reopened = parseToolResult(await client.callTool({ name: 'bb_project_open', arguments: { path: bbPath } }));
	assert.equal(reopened.data.meta.model_format, 'bedrock');
	assert.equal(reopened.data.meta.format_version, '5.0');
	assert.equal(reopened.data.counts.bones, 2);
	assert.equal(reopened.data.counts.cubes, 2);
	assert.equal(reopened.data.counts.textures, 1);
	assert.equal(reopened.data.counts.animations, 1);

	await client.callTool({ name: 'bb_project_close', arguments: {} });
	console.log('ALL MCP SUITE TESTS PASSED!');
} finally {
	await client.close().catch(() => {});
}
