import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = path.resolve(__dirname, '../server/index.mjs');
const WORKSPACE_ROOT = path.resolve(__dirname, '../..');

function parseJsonResult(res) {
	assert.ok(!res.isError, `Tool error: ${res.content?.[0]?.text}`);
	return JSON.parse(res.content[0].text);
}

async function main() {
	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ase-mcp-test-'));
	const transport = new StdioClientTransport({
		command: 'node',
		args: [SERVER_PATH],
		stderr: 'inherit',
	});
	const client = new Client({ name: 'aseprite-mcp-tester', version: '1.0.0' });
	await client.connect(transport);

	const results = [];
	const record = (name, detail = 'ok') => {
		results.push({ name, detail });
		console.log(`[PASS] ${name}: ${detail}`);
	};

	try {
		// 1. Verify all tool names stay safely under Antigravity's 64-char prefixed limit
		const toolsRes = await client.listTools();
		const tools = toolsRes.tools || [];
		assert.equal(tools.length, 39, `Expected 39 aseprite tools, got ${tools.length}`);
		for (const t of tools) {
			const prefixed = `mcp_aseprite-mcp_aseprite_${t.name}`;
			assert.ok(prefixed.length <= 64, `Tool name too long (${prefixed.length}): ${prefixed}`);
		}
		record('tool_names_under_64', `${tools.length} tools checked`);

		// 2. Create sprite & generate hue-shifted ramps
		const doc = parseJsonResult(await client.callTool({
			name: 'ase_doc_create',
			arguments: { width: 32, height: 32, color_mode: 'RGB', layer_name: 'Base', fill_color: '#20242c' },
		}));
		const docId = doc.doc_id;
		record('doc_create', `doc_id=${docId} (${doc.width}x${doc.height})`);

		const rampRes = parseJsonResult(await client.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				ramps: { primary: '#567846', belly: '#cbb88a' },
				steps: 5,
			},
		}));
		assert.equal(rampRes.ramps.primary.colors.length, 5);
		record('palette_ramp', `palette_size=${rampRes.palette_size}`);

		// 2b. Verify sector-aware OKLCH ramp math: warm tan shadows MUST shift toward warm umber (R >= G), NEVER sickly green (G > R)!
		const tanTest = parseJsonResult(await client.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				ramps: { tan: '#cbb88a' },
				steps: 5,
				harmonize_tint: '#443d34',
				harmonize_amount: 0.14,
				apply_to_sprite: false,
			},
		}));
		const tanDark = tanTest.ramps.tan.colors[0];
		const tdR = parseInt(tanDark.slice(1, 3), 16);
		const tdG = parseInt(tanDark.slice(3, 5), 16);
		const tdB = parseInt(tanDark.slice(5, 7), 16);
		assert.ok(tdR >= tdG && tdG >= tdB, `Expected warm umber shadow for tan ramp, got ${tanDark} (R=${tdR},G=${tdG},B=${tdB})`);
		record('sector_hue_shift_no_green_tan', `#cbb88a shadow=${tanDark} (warm umber OK)`);

		// 3. Test strict region lock (no bleed outside rect:4,4,10,10)
		parseJsonResult(await client.callTool({
			name: 'ase_draw',
			arguments: {
				doc_id: docId,
				tool: 'pencil',
				color: '#ff0000',
				points: [{ x: 0, y: 0 }, { x: 31, y: 31 }],
				region: 'rect:4,4,10,10',
			},
		}));
		const outside = parseJsonResult(await client.callTool({
			name: 'ase_read_pixels',
			arguments: { doc_id: docId, x: 0, y: 0, w: 4, h: 4 },
		}));
		assert.equal(outside.color_counts['#ff0000'] || 0, 0, 'Pixel bled outside region mask!');
		const inside = parseJsonResult(await client.callTool({
			name: 'ase_read_pixels',
			arguments: { doc_id: docId, x: 4, y: 4, w: 10, h: 10 },
		}));
		assert.ok((inside.color_counts['#ff0000'] || 0) > 0, 'Expected red pixels inside locked region');
		record('region_lock_no_bleed', `inside_red=${inside.color_counts['#ff0000']}, outside_red=0`);

		// 4. Test headless GradientInk with Bayer 4x4 dithering (our C++ patch!)
		const gradColors = rampRes.ramps.primary.colors;
		parseJsonResult(await client.callTool({
			name: 'ase_gradient',
			arguments: {
				doc_id: docId,
				from_color: gradColors[0],
				to_color: gradColors[4],
				p0: { x: 4, y: 4 },
				p1: { x: 13, y: 13 },
				gradient_type: 'linear',
				dithering_matrix: 'bayer4x4',
				region: 'rect:4,4,10,10',
			},
		}));
		const gradRead = parseJsonResult(await client.callTool({
			name: 'ase_read_pixels',
			arguments: { doc_id: docId, x: 4, y: 4, w: 10, h: 10 },
		}));
		assert.ok(Object.keys(gradRead.color_counts).length >= 2, 'Expected Bayer-dithered gradient colors');
		record('headless_bayer_gradient', `unique_colors=${Object.keys(gradRead.color_counts).length}`);

		// 5. Test headless ShadingInk ramp-stepping (our C++ patch!)
		parseJsonResult(await client.callTool({
			name: 'ase_draw',
			arguments: {
				doc_id: docId,
				fill_region: true,
				color: gradColors[2],
				region: 'rect:16,4,8,8',
			},
		}));
		parseJsonResult(await client.callTool({
			name: 'ase_shade_stroke',
			arguments: {
				doc_id: docId,
				ramp_name: 'primary',
				direction: 'darker',
				points: [{ x: 17, y: 5 }, { x: 22, y: 5 }],
				brush_size: 1,
				region: 'rect:16,4,8,8',
			},
		}));
		const shadeRead = parseJsonResult(await client.callTool({
			name: 'ase_read_pixels',
			arguments: { doc_id: docId, x: 17, y: 5, w: 6, h: 1 },
		}));
		assert.equal(shadeRead.color_counts[gradColors[1].toLowerCase()] || 0, 6, `Expected ShadingInk to step ${gradColors[2]} -> ${gradColors[1]}, got ${JSON.stringify(shadeRead.color_counts)}`);
		record('headless_shading_ink', `${gradColors[2]} -> ${gradColors[1]} (6/6 px)`);

		// 6. Layers & Blend modes + Undo/Redo
		const layers = parseJsonResult(await client.callTool({
			name: 'ase_layer_manage',
			arguments: { doc_id: docId, action: 'create', name: 'Highlight', blend_mode: 'ADDITION', opacity: 140 },
		}));
		assert.ok(layers.some((l) => l.name === 'Highlight' && l.blend_mode === 'ADDITION'));
		await client.callTool({ name: 'ase_undo', arguments: { doc_id: docId } });
		const afterUndo = parseJsonResult(await client.callTool({ name: 'ase_layer_list', arguments: { doc_id: docId } }));
		assert.ok(!afterUndo.some((l) => l.name === 'Highlight'));
		await client.callTool({ name: 'ase_redo', arguments: { doc_id: docId } });
		const afterRedo = parseJsonResult(await client.callTool({ name: 'ase_layer_list', arguments: { doc_id: docId } }));
		assert.ok(afterRedo.some((l) => l.name === 'Highlight'));
		record('layers_undo_redo', 'ADDITION layer undo/redo verified');

		// 7. Built-in palette list & Indexed Bayer quantization
		const pals = parseJsonResult(await client.callTool({ name: 'ase_palette_list', arguments: {} }));
		assert.ok(pals.palettes.length >= 40, `Expected >=40 built-in palettes, got ${pals.palettes.length}`);
		await client.callTool({
			name: 'ase_color_mode',
			arguments: { doc_id: docId, mode: 'INDEXED', dithering: 'ordered', dithering_matrix: 'bayer4x4' },
		});
		const asePath = path.join(tmpDir, 'test.aseprite');
		await client.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId, path: asePath } });
		assert.ok(fs.existsSync(asePath) && fs.statSync(asePath).size > 100);
		record('indexed_dither_save_aseprite', `${pals.palettes.length} palettes, saved ${fs.statSync(asePath).size} bytes`);

		// 8. Reopen .aseprite & sync real Blockbench .bbmodel (test mirror_pair & UV audit)
		const reopened = parseJsonResult(await client.callTool({ name: 'ase_doc_open', arguments: { path: asePath } }));
		assert.equal(reopened.color_mode, 'INDEXED');

		const triSrc = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-assets', 'dinosaur', 'triceratops.bbmodel');
		if (fs.existsSync(triSrc)) {
			const synced = parseJsonResult(await client.callTool({
				name: 'ase_sync_bbmodel',
				arguments: { bbmodel_path: triSrc, aseprite_path: path.join(tmpDir, 'tri.aseprite') },
			}));
			const bbId = synced.doc.doc_id;
			assert.ok(synced.faces > 20, `Expected >20 faces, got ${synced.faces}`);
			const uvVerify = parseJsonResult(await client.callTool({ name: 'ase_verify_uv', arguments: { doc_id: bbId } }));
			assert.ok(uvVerify.coverage_pct > 50, `Expected >50% UV coverage, got ${uvVerify.coverage_pct}%`);
			assert.equal(typeof uvVerify.avg_saturation, 'number', 'Expected avg_saturation telemetry');
			assert.equal(typeof uvVerify.rest_zone_delta, 'number', 'Expected rest_zone_delta telemetry');
			assert.ok(Array.isArray(uvVerify.art_warnings), 'Expected art_warnings array');
			const palPrev = await client.callTool({ name: 'ase_palette_preview', arguments: { doc_id: docId } });
			assert.ok(palPrev.content.some((c) => c.type === 'image'));
			record('bbmodel_sync_verify_uv', `${synced.bones} bones, ${synced.cubes} cubes, ${synced.faces} faces, cov=${uvVerify.coverage_pct}%, sat=${uvVerify.avg_saturation}, restΔ=${uvVerify.rest_zone_delta}`);

			// 8b. Verify organic_countershade + longitudinal_gradient execute cleanly
			parseJsonResult(await client.callTool({
				name: 'ase_pattern',
				arguments: {
					doc_id: bbId,
					pattern: 'organic_countershade',
					region: 'cube:lowerBodyBreathing',
					colors: ['#262c25', '#4b5544', '#7a7e6b', '#b5ae99', '#d2cab6'],
				},
			}));
			parseJsonResult(await client.callTool({
				name: 'ase_pattern',
				arguments: {
					doc_id: bbId,
					pattern: 'longitudinal_gradient',
					region: 'cube:leftHorn1',
					colors: ['#3b3530', '#6e655c', '#aba194', '#cfc7b8'],
					axis: 'auto',
					reverse: true,
				},
			}));
			record('organic_patterns', 'organic_countershade + longitudinal_gradient OK');

			// 8c. Multi-anchor OKLCH bridge ramp (F&A 3-swatch -> 12 smooth steps)
			const bridgeRes = parseJsonResult(await client.callTool({
				name: 'ase_palette_ramp',
				arguments: {
					doc_id: bbId,
					anchors: {
						hide: ['#262321', '#6c6252', '#d5c8b4'],
						frill: ['#3b1815', '#b33827', '#de7e38'],
					},
					steps: 12,
					harmonize_tint: '#443d34',
					harmonize_amount: 0.12,
				},
			}));
			assert.equal(bridgeRes.ramps.hide.colors.length, 12);
			assert.equal(bridgeRes.ramps.frill.colors.length, 12);
			record('bridge_ramp_anchors', `hide=${bridgeRes.ramps.hide.colors[0]}..${bridgeRes.ramps.hide.colors[11]} (12 steps)`);

			// 8d. Fresh V2 painterly doc to test FLAT_PLASTIC_REST_ZONE + HORIZONTAL_BANDING telemetry detectors
			const detSync = parseJsonResult(await client.callTool({
				name: 'ase_sync_bbmodel',
				arguments: { bbmodel_path: triSrc, aseprite_path: path.join(tmpDir, 'tri_det.aseprite'), clear_existing: true },
			}));
			const detId = detSync.doc.doc_id;
			parseJsonResult(await client.callTool({
				name: 'ase_draw',
				arguments: { doc_id: detId, fill_region: true, color: '#555555', region: 'mapped' },
			}));
			const flatAudit = parseJsonResult(await client.callTool({ name: 'ase_verify_uv', arguments: { doc_id: detId } }));
			assert.ok(flatAudit.art_warnings.some((w) => w.startsWith('FLAT_PLASTIC_REST_ZONE')), `Expected FLAT_PLASTIC_REST_ZONE warning, got ${JSON.stringify(flatAudit.art_warnings)}`);
			assert.ok(flatAudit.art_warnings.some((w) => w.startsWith('HORIZONTAL_BANDING')), `Expected HORIZONTAL_BANDING warning on flat fill, got ${JSON.stringify(flatAudit.art_warnings)}`);
			assert.ok(flatAudit.art_warnings.some((w) => w.startsWith('POSTERIZED_PALETTE')), `Expected POSTERIZED_PALETTE warning on flat fill, got ${JSON.stringify(flatAudit.art_warnings)}`);
			record('telemetry_detectors', `flat_rest=${flatAudit.rest_zone_delta}, runX=${flatAudit.flank_run_x}, warnings=${flatAudit.art_warnings.length}`);

			// 8e. Test all 8 new V2 painterly patterns & quantitative anti-banding / rest-zone checks!
			const hideRamp = bridgeRes.ramps.hide.colors;
			parseJsonResult(await client.callTool({
				name: 'ase_pattern',
				arguments: {
					doc_id: detId,
					pattern: 'drip_countershade',
					region: 'mapped',
					colors: hideRamp,
					split: 0.54,
					softness: 0.70,
					drip_depth: 0.36,
					scale: 0.95,
				},
			}));
			parseJsonResult(await client.callTool({
				name: 'ase_pattern',
				arguments: {
					doc_id: detId,
					pattern: 'tactile_hide',
					region: ['facing:up', 'facing:down'],
					colors: hideRamp,
					scale: 1.0,
					strength: 0.85,
				},
			}));
			const v2PatAudit = parseJsonResult(await client.callTool({ name: 'ase_verify_uv', arguments: { doc_id: detId } }));
			assert.ok(v2PatAudit.rest_zone_delta >= 4 && v2PatAudit.rest_zone_delta <= 20, `Expected tactile rest_zone_delta in [4..20], got ${v2PatAudit.rest_zone_delta}`);
			assert.ok(v2PatAudit.flank_run_x < 1.9, `Expected drip_countershade flank_run_x < 1.9, got ${v2PatAudit.flank_run_x}`);
			const colorsBeforeGlaze = v2PatAudit.unique_colors;

			// Also exercise remaining 6 painterly patterns cleanly
			for (const pCfg of [
				{ pattern: 'pebble_spots', region: 'face:lowerBodyBreathing:east', colors: ['#262321', '#5c5246', '#c2b6a2'] },
				{ pattern: 'painterly_rosettes', region: 'face:upperBodyBreathing:east', colors: ['#2d1d13', '#c88d42'] },
				{ pattern: 'painterly_fur', region: 'face:neck:east', colors: ['#3d281a', '#a87b48', '#e8d39f'], fringe_bottom: true },
				{ pattern: 'layered_feathers', region: 'face:tail1:east', colors: ['#2e241b', '#755c47', '#cbb79c'] },
				{ pattern: 'dorsal_chevrons', region: 'face:tail2:east', colors: ['#252120', '#5a5045'] },
				{ pattern: 'skin_folds', region: 'face:leftLeg:east', colors: ['#2a2420', '#8d8070'] },
			]) {
				parseJsonResult(await client.callTool({ name: 'ase_pattern', arguments: { doc_id: detId, ...pCfg } }));
			}
			record('v2_painterly_patterns', `8/8 OK (restΔ=${v2PatAudit.rest_zone_delta}, flankRunX=${v2PatAudit.flank_run_x}, colors=${colorsBeforeGlaze})`);

			// 8f. Verify painterly_glaze AO preserves micro-texture (does NOT collapse lowerBodyBreathing:up to 1 color!)
			parseJsonResult(await client.callTool({
				name: 'ase_bake_3d_shading',
				arguments: {
					doc_id: detId,
					region: 'mapped',
					mode: 'painterly_glaze',
					crevice_only: true,
					ao_strength: 0.24,
					ao_distance: 4.5,
					shadow_tint: '#241e26',
				},
			}));
			const backPx = parseJsonResult(await client.callTool({ name: 'ase_read_pixels', arguments: { doc_id: detId, face: 'lowerBodyBreathing:up' } }));
			assert.ok(Object.keys(backPx.color_counts).length >= 3, `Expected painterly_glaze to preserve >=3 colors on back, got ${Object.keys(backPx.color_counts).length}`);
			record('painterly_glaze_preserves_grain', `lowerBodyBreathing:up unique_colors=${Object.keys(backPx.color_counts).length}`);

			// 8g. Verify ase_paint_grid alpha / darken / lighten / tint directives + mirroring
			const gridRes = parseJsonResult(await client.callTool({
				name: 'ase_paint_grid',
				arguments: {
					doc_id: detId,
					face: 'head:east',
					mirror_pair: true,
					blend: 'alpha',
					rows: ['dl', 'tr'],
					legend: {
						d: 'darken:25',
						l: 'lighten:20',
						t: 'tint:#c43e31:45',
						r: '#d8e048aa',
					},
				},
			}));
			assert.equal(gridRes.mirrored_face, 'head:west');
			assert.ok(gridRes.pixels_written >= 8, `Expected mirrored grid pixels >= 8, got ${gridRes.pixels_written}`);
			record('paint_grid_glaze_directives', `written=${gridRes.pixels_written}, mirror=${gridRes.mirrored_face}`);

			// 8h. Verify ase_paint_strokes symmetry + shared-UV guard + no bleed
			const sharedRes = parseJsonResult(await client.callTool({
				name: 'ase_paint_strokes',
				arguments: {
					doc_id: detId,
					face: 'frillL:north',
					mirror_pair: true,
					strokes: [
						{ kind: 'curve', points: [{ x: 2, y: 2 }, { x: 6, y: 5 }, { x: 9, y: 9 }], color: '#c43e31', opacity: 0.7, radius: 1.0, feather: 0.4 },
						{ kind: 'spot', points: [{ x: 5, y: 5 }], color: '#e28838', opacity: 0.85, radius: 1.2, feather: 0.5 },
					],
					manual_aa: true,
				},
			}));
			assert.equal(sharedRes.shared_uv_skipped_mirror, true, 'Expected shared UV mirror skip on frillL:north!');
			assert.equal(sharedRes.blocked_outside_mask, 0);
			const nonSharedRes = parseJsonResult(await client.callTool({
				name: 'ase_paint_strokes',
				arguments: {
					doc_id: detId,
					face: 'head:east',
					mirror_pair: true,
					strokes: [{ kind: 'ellipse', points: [{ x: 1, y: 2 }, { x: 4, y: 5 }], color: '#a83428', opacity: 0.5, fill: true, feather: 0.4 }],
				},
			}));
			assert.equal(nonSharedRes.mirrored_face, 'head:west');
			assert.equal(nonSharedRes.shared_uv_skipped_mirror, false);
			record('paint_strokes_and_shared_uv_guard', `frill_shared_skip=true, head_mirrored=${nonSharedRes.mirrored_face}`);

			// 8i. Verify ase_outline mode="manual_aa"
			const aaRes = parseJsonResult(await client.callTool({
				name: 'ase_outline',
				arguments: { doc_id: detId, mode: 'manual_aa', region: 'cube:lowerBodyBreathing', threshold: 40, strength: 0.35 },
			}));
			assert.equal(aaRes.mode, 'manual_aa');
			record('outline_manual_aa', `faces_processed=${aaRes.faces_processed}`);

			// 8j. Verify V3 airbrush detectors catch bloated/muddy V2 output!
			const muddyAudit = parseJsonResult(await client.callTool({ name: 'ase_verify_uv', arguments: { doc_id: detId } }));
			assert.ok(muddyAudit.art_warnings.some((w) => w.startsWith('AIRBRUSH_MUD') || w.startsWith('AIRBRUSH_BLOATED_PALETTE')), `Expected airbrush detector warning on float-blended model, got ${JSON.stringify(muddyAudit.art_warnings)}`);
			assert.equal(typeof muddyAudit.seam_3d_audit?.mean_seam_delta, 'number');
			record('v3_airbrush_and_seam_detectors', `uniq=${muddyAudit.unique_colors}, c80=${muddyAudit.c80_colors}, tiny=${muddyAudit.tiny_delta_pct}%, seamΔ=${muddyAudit.seam_3d_audit.mean_seam_delta}`);

			// 8k. Test V3 3D-POV crisp pipeline: ase_render_ortho + world_countershade + crisp_* + scalloped_arches + ase_project_3d + palette_step_ao + ase_quantize!
			const v3Sync = parseJsonResult(await client.callTool({
				name: 'ase_sync_bbmodel',
				arguments: { bbmodel_path: triSrc, aseprite_path: path.join(tmpDir, 'tri_v3.aseprite'), clear_existing: true },
			}));
			const v3Id = v3Sync.doc.doc_id;
			const v3Pal = parseJsonResult(await client.callTool({
				name: 'ase_palette_ramp',
				arguments: {
					doc_id: v3Id,
					anchors: {
						dorsal: ['#2e241d', '#5d4d3e'],
						belly: ['#7a6959', '#b8a896', '#d6c6b2'],
						mark: ['#261e19', '#40332a', '#59483b', '#705c4d'],
					},
					steps: 5,
				},
			}));
			const orthoRes = await client.callTool({
				name: 'ase_render_ortho',
				arguments: { doc_id: v3Id, mode: 'blueprint', views: ['side_right', 'top', 'front'] },
			});
			assert.ok(orthoRes.content.some((c) => c.type === 'image'));
			const orthoMeta = JSON.parse(orthoRes.content[0].text);
			assert.ok(orthoMeta.views_meta.length === 3 && orthoMeta.views_meta[0].cube_boxes.length > 5);
			record('render_ortho_blueprint', `views=${orthoMeta.views_meta.length}, side_size=${orthoMeta.views_meta[0].ortho_size.join('x')}, cubes=${orthoMeta.views_meta[0].cube_boxes.length}`);

			const bodyChain = ['cube:lowerBodyBreathing', 'cube:upperBodyBreathing', 'cube:neck', 'cube:head', 'cube:tail*'];
			const bodyRamp = [...v3Pal.ramps.dorsal.colors.slice(0, 3), ...v3Pal.ramps.belly.colors];
			parseJsonResult(await client.callTool({
				name: 'ase_pattern',
				arguments: {
					doc_id: v3Id,
					pattern: 'world_countershade',
					region: bodyChain,
					colors: bodyRamp,
					split: 0.56,
					softness: 0.44,
				},
			}));
			parseJsonResult(await client.callTool({
				name: 'ase_pattern',
				arguments: {
					doc_id: v3Id,
					pattern: 'scalloped_arches',
					region: bodyChain,
					colors: [bodyRamp[0], bodyRamp[1], bodyRamp[3], bodyRamp[bodyRamp.length - 1]],
					arch_count: 5,
					arch_height: 0.36,
					spot_colors: [v3Pal.ramps.mark.colors[0], v3Pal.ramps.mark.colors[2]],
				},
			}));
			parseJsonResult(await client.callTool({
				name: 'ase_pattern',
				arguments: {
					doc_id: v3Id,
					pattern: 'crisp_scale_weave',
					region: ['facing:up', 'facing:down'],
					colors: bodyRamp.slice(0, 3),
				},
			}));
			parseJsonResult(await client.callTool({
				name: 'ase_pattern',
				arguments: {
					doc_id: v3Id,
					pattern: 'crisp_fur_weave',
					region: 'cube:leftLeg',
					colors: bodyRamp.slice(1, 5),
					fringe_bottom: false,
				},
			}));
			parseJsonResult(await client.callTool({
				name: 'ase_pattern',
				arguments: {
					doc_id: v3Id,
					pattern: 'crisp_rosettes',
					region: 'cube:leftThigh',
					colors: v3Pal.ramps.mark.colors,
					secondary_color: bodyRamp[5],
					shade_aware: true,
				},
			}));
			// Project crisp 3D crescent + arch + ASCII shade row symmetrically!
			const projRes = parseJsonResult(await client.callTool({
				name: 'ase_project_3d',
				arguments: {
					doc_id: v3Id,
					view: 'side_right',
					region: bodyChain,
					symmetric: true,
					depth_mode: 'all',
					rows: ['MM..'],
					legend: { '.': 'skip', M: 'shade:mark' },
					offset_x: 35,
					offset_y: 22,
					strokes: [
						{ kind: 'crescent', center: { x: 42, y: 20 }, rx: 6, ry: 5, inner_offset: { dx: 0, dy: 2 }, inner_scale: 0.78, shade_ramp: 'mark' },
						{ kind: 'arch', x0: 28, x1: 42, y_base: 26, y_peak: 18, thickness: 1.4, shade_ramp: 'mark' },
						{ kind: 'rosette', center: { x: 36, y: 24 }, rx: 2.0, ry: 2.0, gap_angle: 0.7, shade_ramp: 'mark', inner_color: bodyRamp[5] },
						{ kind: 'band', y0: 28, y1: 29, wave_amp: 0.5, wave_freq: 0.4, shade_ramp: 'mark' },
					],
				},
			}));
			assert.ok(projRes.pixels_written > 20 && projRes.faces_hit_count >= 2, `Expected 3D projection to hit joined cubes, got ${JSON.stringify(projRes)}`);

			// Test palette_step_ao + ase_quantize crisp lock!
			parseJsonResult(await client.callTool({
				name: 'ase_bake_3d_shading',
				arguments: { doc_id: v3Id, region: 'mapped', mode: 'palette_step_ao', crevice_only: true, ao_strength: 0.25 },
			}));
			parseJsonResult(await client.callTool({
				name: 'ase_quantize',
				arguments: { doc_id: v3Id, region: 'mapped' },
			}));
			const v3Audit = parseJsonResult(await client.callTool({ name: 'ase_verify_uv', arguments: { doc_id: v3Id } }));
			assert.ok(v3Audit.c80_colors <= 24, `Expected crisp c80_colors <= 24, got ${v3Audit.c80_colors}`);
			assert.ok(v3Audit.tiny_delta_pct <= 8.0, `Expected tiny_delta_pct <= 8%, got ${v3Audit.tiny_delta_pct}%`);
			assert.ok(v3Audit.zero_delta_pct >= 12.0, `Expected zero_delta_pct >= 12%, got ${v3Audit.zero_delta_pct}%`);
			const torsoSeam = v3Audit.seam_3d_audit.worst_seams.find((s) => s.pair.includes('lowerBodyBreathing:east') && s.pair.includes('upperBodyBreathing:east'));
			assert.ok(!torsoSeam || torsoSeam.delta < 28, `Expected smooth lowerBody<->upperBody seam (<28), got ${torsoSeam?.delta}`);
			record('v3_crisp_3d_pipeline', `uniq=${v3Audit.unique_colors}, c80=${v3Audit.c80_colors}, zero=${v3Audit.zero_delta_pct}%, tiny=${v3Audit.tiny_delta_pct}%, proj_px=${projRes.pixels_written}`);

			// 8l. Test V4 ase_inspect_3d_net, ase_paint_net (atomic + strict_size + mirror_pair), style_mode & same_material_mean_delta!
			const netRes = await client.callTool({
				name: 'ase_inspect_3d_net',
				arguments: { doc_id: v3Id, cubes: ['head', 'beak'], zoom: 10, show_occlusion: true },
			});
			assert.ok(netRes.content.some((c) => c.type === 'image'), 'Expected PNG from ase_inspect_3d_net');
			const netJson = JSON.parse(netRes.content[0].text);
			assert.equal(netJson.cubes.length, 2);
			const headNorth = netJson.cubes[0].faces.find((f) => f.id === 'head:north');
			assert.ok(headNorth && headNorth.same_cube_edges.length >= 2, 'Expected same_cube_edges on head:north');
			assert.ok(headNorth.cross_cube_edges.length >= 1, 'Expected cross_cube_edges on head:north');
			assert.equal(typeof headNorth.occluded_pct, 'number');

			// strict_size must reject wrong dimensions
			const badSize = await client.callTool({
				name: 'ase_paint_net',
				arguments: {
					doc_id: v3Id,
					strict_size: true,
					legend: { a: '#332922' },
					faces: [{ face: 'head:east', rows: ['aa'] }],
				},
			});
			assert.equal(badSize.isError, true, 'Expected strict_size error on mismatched face dimensions');

			// Atomic multi-face paint with mirror_pair
			const paintNetRes = parseJsonResult(await client.callTool({
				name: 'ase_paint_net',
				arguments: {
					doc_id: v3Id,
					strict_size: true,
					legend: { a: '#332922', b: '#7c7065', c: '#b8a896' },
					faces: [
						{ face: 'head:east', mirror_pair: true, rows: ['aaaaaa', 'abbbba', 'abccba', 'abccba', 'abbbba', 'acccca', 'cccccc', 'cccccc'] },
						{ face: 'beak:north', mirror_pair: false, rows: ['aaaaaa', 'abbbba', 'abbbba', 'abbbba', 'aaaaaa', 'aaaaaa'] },
					],
				},
			}));
			assert.equal(paintNetRes.face_count, 2);
			assert.equal(paintNetRes.painted_faces[0].mirrored, 'head:west');

			const v4Hd = parseJsonResult(await client.callTool({ name: 'ase_verify_uv', arguments: { doc_id: v3Id, style_mode: 'hd_painterly_2x' } }));
			const v4Crisp = parseJsonResult(await client.callTool({ name: 'ase_verify_uv', arguments: { doc_id: v3Id, style_mode: 'crisp_1x' } }));
			assert.equal(v4Hd.style_mode, 'hd_painterly_2x');
			assert.equal(v4Crisp.style_mode, 'crisp_1x');
			assert.equal(typeof v4Hd.seam_3d_audit.same_material_mean_delta, 'number');
			record('v4_net_and_telemetry', `net_occ=${headNorth.occluded_pct}%, edges=${headNorth.same_cube_edges.length}/${headNorth.cross_cube_edges.length}, sameMatΔ=${v4Hd.seam_3d_audit.same_material_mean_delta}`);

			// 8m. Verify V6 honesty checks: FLAT_BACKGROUND_WALL & UNIFORM_ROW_BANDING
			const honSync = parseJsonResult(await client.callTool({
				name: 'ase_sync_bbmodel',
				arguments: { bbmodel_path: triSrc, aseprite_path: path.join(tmpDir, 'tri_v6_honesty.aseprite'), clear_existing: true },
			}));
			const honId = honSync.doc.doc_id;
			const honLegend = {
				a: '#382e26', b: '#4a3d33', c: '#5c4e41', d: '#6f6052', e: '#827364', f: '#958677',
				x: '#29201a',
			};
			// Paint a 60%-single-color face with 2x2 squares + a mechanical horizontal-stripe face
			parseJsonResult(await client.callTool({
				name: 'ase_paint_net',
				arguments: {
					doc_id: honId,
					strict_size: true,
					legend: honLegend,
					faces: [
						{
							face: 'leftThigh:west',
							mirror_pair: false,
							rows: [
								'bbbbbbbbbb',
								'bbxxbbbbbb',
								'bbxxbbxxbb',
								'bbbbbbxxbb',
								'bbbbbbbbbb',
								'bxxbbbbbbb',
								'bxxbbbbbxb',
								'bbbbbbbbbb',
								'bbbbxxbbbb',
								'bbbbxxbbbb',
								'bbbbbbbbbb',
								'bbbbbbbbbb',
							],
						},
						{
							face: 'lowerBodyBreathing:east',
							mirror_pair: false,
							rows: [
								'aaaaaaaaaaaaaaaa',
								'aaaaaaaaaaaaaaaa',
								'bbbbbbbbbbbbbbbb',
								'bbbbbbbbbbbbbbbb',
								'cccccccccccccccc',
								'cccccccccccccccc',
								'dddddddddddddddd',
								'dddddddddddddddd',
								'eeeeeeeeeeeeeeee',
								'eeeeeeeeeeeeeeee',
								'ffffffffffffffff',
								'ffffffffffffffff',
								'aaaaaaaaaaaaaaaa',
								'bbbbbbbbbbbbbbbb',
								'cccccccccccccccc',
								'dddddddddddddddd',
							],
						},
					],
				},
			}));
			const honBad = parseJsonResult(await client.callTool({ name: 'ase_verify_uv', arguments: { doc_id: honId } }));
			assert.ok(honBad.dominant_color_faces.some((d) => d.id === 'leftThigh:west'), `Expected leftThigh:west in dominant_color_faces, got ${JSON.stringify(honBad.dominant_color_faces)}`);
			assert.ok(honBad.horizontal_stripe_faces.some((d) => d.id === 'lowerBodyBreathing:east'), `Expected lowerBodyBreathing:east in horizontal_stripe_faces, got ${JSON.stringify(honBad.horizontal_stripe_faces)}`);
			assert.ok(honBad.art_warnings.some((w) => w.startsWith('FLAT_BACKGROUND_WALL')), `Expected FLAT_BACKGROUND_WALL warning`);
			assert.ok(honBad.art_warnings.some((w) => w.startsWith('UNIFORM_ROW_BANDING')), `Expected UNIFORM_ROW_BANDING warning`);

			// Repaint both faces with genuinely varied multi-tone pixel art and verify both clear
			parseJsonResult(await client.callTool({
				name: 'ase_paint_net',
				arguments: {
					doc_id: honId,
					strict_size: true,
					legend: honLegend,
					faces: [
						{
							face: 'leftThigh:west',
							mirror_pair: false,
							rows: [
								'abxbcdefac',
								'bcadefxcbd',
								'xabcfedbac',
								'cdxbaecfde',
								'dxacfbdecf',
								'efbdxcaebd',
								'facxedfbca',
								'bdefacxedb',
								'cxaefdbacf',
								'debcxafebd',
								'exfdbcxafe',
								'fbcedaxfcb',
							],
						},
						{
							face: 'lowerBodyBreathing:east',
							mirror_pair: false,
							rows: [
								'abxbcdefacdbexaf',
								'bcadefxcbdxafecd',
								'xabcfedbacdefxba',
								'cdxbaecfdeaxcbdf',
								'dxacfbdecfbeaxdc',
								'efbdxcaebdcfxbea',
								'facxedfbcaedbxfe',
								'bdefacxedbfacxeb',
								'cxaefdbacfedxbac',
								'debcxafebdcafxdc',
								'exfdbcxafedbaxef',
								'fbcedaxfcbefcdxa',
								'abxbcdefacdbexaf',
								'bcadefxcbdxafecd',
								'xabcfedbacdefxba',
								'cdxbaecfdeaxcbdf',
							],
						},
					],
				},
			}));
			const honGood = parseJsonResult(await client.callTool({ name: 'ase_verify_uv', arguments: { doc_id: honId } }));
			assert.ok(!honGood.dominant_color_faces.some((d) => d.id === 'leftThigh:west'), `Expected leftThigh:west cleared from dominant_color_faces, got ${JSON.stringify(honGood.dominant_color_faces)}`);
			assert.ok(!honGood.horizontal_stripe_faces.some((d) => d.id === 'lowerBodyBreathing:east'), `Expected lowerBodyBreathing:east cleared from horizontal_stripe_faces, got ${JSON.stringify(honGood.horizontal_stripe_faces)}`);
			record('v6_honesty_detectors', `flagged=${honBad.dominant_color_faces.length}/${honBad.horizontal_stripe_faces.length}, cleared=OK, maxTop1=${honBad.max_face_top1_pct}%->${honGood.max_face_top1_pct}%`);
		}

		// 9. Palette swap test
		const swDoc = parseJsonResult(await client.callTool({
			name: 'ase_doc_create',
			arguments: { width: 8, height: 8, fill_color: '#567846' },
		}));
		const swRes = parseJsonResult(await client.callTool({
			name: 'ase_palette_swap',
			arguments: {
				doc_id: swDoc.doc_id,
				swaps: [{ from: '#567846', to: '#8a3324' }],
				tolerance: 2,
			},
		}));
		assert.equal(swRes.changed_pixels, 64);
		record('palette_swap', `changed=${swRes.changed_pixels}/64 px`);

		console.log(`\nALL ${results.length} ASEPRITE MCP TESTS PASSED!`);
	} finally {
		await client.close();
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
}

main().catch((err) => {
	console.error('[FAIL]', err);
	process.exit(1);
});
