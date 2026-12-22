import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { parseBbmodel } from '../server/bbmodel_uv.mjs';
import { drawText, fillRect, makePng } from '../server/region_render.mjs';
import { LEGEND, MASTER_PALETTE } from './v6_tri/palette.mjs';
import { HEAD_BEAK_MOUTH_FACES } from './v6_tri/head_beak_mouth.mjs';
import { FRILL_HORNS_FACES } from './v6_tri/frill_horns.mjs';
import { TORSO_NECK_TAIL_FACES } from './v6_tri/torso_neck_tail.mjs';
import { LIMBS_FEET_FACES } from './v6_tri/limbs_feet.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '../..');
const ASE_SERVER = path.resolve(__dirname, '../server/index.mjs');
const BB_SERVER = path.resolve(WORKSPACE_ROOT, 'blockbench-mcp/server/index.mjs');

const SRC_MODEL = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-assets', 'dinosaur', 'triceratops.bbmodel');
const ORIG_PNG = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-decompiled', 'assets', 'fossil', 'textures', 'entity', 'triceratops', 'triceratops_male.png');
const OUT_DIR = path.resolve(__dirname, '../demo/v6');
fs.mkdirSync(OUT_DIR, { recursive: true });

function parseJson(res) {
	assert.ok(!res.isError, `MCP Error: ${res.content?.[0]?.text}`);
	return JSON.parse(res.content[0].text);
}

async function connect(serverPath, name) {
	const transport = new StdioClientTransport({ command: 'node', args: [serverPath], stderr: 'inherit' });
	const client = new Client({ name, version: '1.0.0' });
	await client.connect(transport);
	return client;
}

function blitScaled(out, src, dx, dy, maxW, maxH) {
	const scale = Math.min(maxW / src.width, maxH / src.height);
	const dw = Math.round(src.width * scale);
	const dh = Math.round(src.height * scale);
	const ox = dx + Math.floor((maxW - dw) / 2);
	const oy = dy + Math.floor((maxH - dh) / 2);
	for (let y = 0; y < dh; y++) {
		const sy = Math.min(src.height - 1, Math.floor(y / scale));
		for (let x = 0; x < dw; x++) {
			const sx = Math.min(src.width - 1, Math.floor(x / scale));
			const so = (sy * src.width + sx) * 4;
			const dof = ((oy + y) * out.width + (ox + x)) * 4;
			if (src.data[so + 3] > 0) {
				out.data[dof] = src.data[so];
				out.data[dof + 1] = src.data[so + 1];
				out.data[dof + 2] = src.data[so + 2];
				out.data[dof + 3] = 255;
			}
		}
	}
}

function buildSideBySide(leftPath, rightPath, titleLeft, titleRight, outPath) {
	const l = PNG.sync.read(fs.readFileSync(leftPath));
	const r = PNG.sync.read(fs.readFileSync(rightPath));
	const pad = 14, header = 32;
	const out = makePng(l.width + r.width + pad * 3, Math.max(l.height, r.height) + header + pad * 2, [14, 16, 22, 255]);
	fillRect(out, 0, 0, out.width, header, 20, 24, 34, 255);
	drawText(out, titleLeft, pad + 8, 9, [240, 210, 130, 255], 2);
	drawText(out, titleRight, pad * 2 + l.width + 8, 9, [130, 225, 165, 255], 2);
	blitScaled(out, l, pad, header + pad, l.width, l.height);
	blitScaled(out, r, pad * 2 + l.width, header + pad, r.width, r.height);
	fs.writeFileSync(outPath, PNG.sync.write(out));
}

function buildFaceZoomCompare(bbPath, origPath, v6Path, faceIds, outPath, zoom = 11) {
	const manifest = parseBbmodel(bbPath);
	const o = PNG.sync.read(fs.readFileSync(origPath));
	const v = PNG.sync.read(fs.readFileSync(v6Path));
	const crops = faceIds.map((id) => manifest.faces.find((f) => f.id === id)).filter(Boolean).map((f) => ({ name: f.id, ...f.rect }));
	const pad = 12, labelH = 18, gap = 20, cols = 2;
	const rows = Math.ceil(crops.length / cols);
	const colW = Math.max(...crops.map((c) => c.w)) * zoom * 2 + gap + pad * 2;
	const rowHs = [];
	for (let r = 0; r < rows; r++) {
		let mh = 0;
		for (let k = 0; k < cols; k++) { const c = crops[r * cols + k]; if (c) mh = Math.max(mh, c.h * zoom + labelH + pad); }
		rowHs.push(mh);
	}
	const out = makePng(colW * cols + pad, rowHs.reduce((a, b) => a + b, pad * 2), [20, 22, 28, 255]);
	const blitZ = (src, sx0, sy0, w, h, dx0, dy0) => {
		for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
			const so = ((sy0 + y) * src.width + (sx0 + x)) * 4;
			const a = src.data[so + 3];
			for (let zy = 0; zy < zoom; zy++) for (let zx = 0; zx < zoom; zx++) {
				const dof = ((dy0 + y * zoom + zy) * out.width + (dx0 + x * zoom + zx)) * 4;
				if (a === 0) {
					const chk = ((x + y) & 1) ? 48 : 34;
					out.data[dof] = chk; out.data[dof + 1] = chk; out.data[dof + 2] = chk; out.data[dof + 3] = 255;
				} else {
					const e = (zx === 0 || zy === 0) ? 0.90 : 1.0;
					out.data[dof] = Math.round(src.data[so] * e);
					out.data[dof + 1] = Math.round(src.data[so + 1] * e);
					out.data[dof + 2] = Math.round(src.data[so + 2] * e);
					out.data[dof + 3] = 255;
				}
			}
		}
	};
	let cy = pad;
	for (let r = 0; r < rows; r++) {
		for (let k = 0; k < cols; k++) {
			const c = crops[r * cols + k];
			if (!c) continue;
			const cx = pad + k * colW;
			drawText(out, `${c.name} ${c.w}X${c.h} [ORIG | V6]`, cx, cy, [235, 215, 140, 255], 1);
			blitZ(o, c.x, c.y, c.w, c.h, cx, cy + labelH);
			blitZ(v, c.x, c.y, c.w, c.h, cx + c.w * zoom + gap, cy + labelH);
		}
		cy += rowHs[r];
	}
	fs.writeFileSync(outPath, PNG.sync.write(out));
}

const MACRO_4_SHOTS = [
	{ label: 'Flank + Thigh + Legs Macro', cubes: ['lowerBody|upperBody|leftThigh|leftLeg|leftUpperArm|leftLowerArm'], yaw: 90,  pitch: 4,  padding: 1.02 },
	{ label: 'Thigh + Shin Tight Macro',   cubes: ['leftThigh|leftLeg|leftFoot'],                                        yaw: 90,  pitch: 2,  padding: 1.04 },
	{ label: 'Shoulder + Arm + Neck Macro', cubes: ['neck|upperBody|leftUpperArm|leftLowerArm'],                         yaw: 82,  pitch: 4,  padding: 1.04 },
	{ label: 'Tail + Rump + Back Macro',   cubes: ['lowerBody|tail1|tail2|tail3'],                                       yaw: 112, pitch: 18, padding: 1.04 },
];

const ORBIT_12_SHOTS = [
	{ label: '000 Front (-Z)',       cubes: ['.'], yaw: 0,    pitch: 8,   padding: 1.08 },
	{ label: '045 Front-Right',      cubes: ['.'], yaw: 45,   pitch: 14,  padding: 1.08 },
	{ label: '090 Right Side (+X)',  cubes: ['.'], yaw: 90,   pitch: 8,   padding: 1.08 },
	{ label: '135 Back-Right',       cubes: ['.'], yaw: 135,  pitch: 16,  padding: 1.08 },
	{ label: '180 Back (+Z)',        cubes: ['.'], yaw: 180,  pitch: 12,  padding: 1.08 },
	{ label: '225 Back-Left',        cubes: ['.'], yaw: 225,  pitch: 16,  padding: 1.08 },
	{ label: '270 Left Side (-X)',   cubes: ['.'], yaw: 270,  pitch: 8,   padding: 1.08 },
	{ label: '315 Front-Left',       cubes: ['.'], yaw: 315,  pitch: 14,  padding: 1.08 },
	{ label: 'Top-Down (+85)',       cubes: ['.'], yaw: 0,    pitch: 85,  padding: 1.08 },
	{ label: 'Bottom-Up (-85)',      cubes: ['.'], yaw: 0,    pitch: -85, padding: 1.08 },
	{ label: 'Front-Low (-18)',      cubes: ['.'], yaw: 28,   pitch: -18, padding: 1.08 },
	{ label: 'Back-High (+42)',      cubes: ['.'], yaw: 155,  pitch: 42,  padding: 1.08 },
];

const PART_12_SHOTS = [
	{ label: 'Head 3/4 (Eyes)',          cubes: ['head|beak|frill|horn'],                         yaw: 40,  pitch: 12,  padding: 1.05 },
	{ label: 'Face Front',               cubes: ['head|beak|horn'],                               yaw: 0,   pitch: 4,   padding: 1.05 },
	{ label: 'Head Top (Brow/Snout)',    cubes: ['head|beak|noseHorn'],                           yaw: 0,   pitch: 82,  padding: 1.08, isolate_cubes: true },
	{ label: 'OPEN MOUTH (speak t=0.5)', cubes: ['head|beak'],                                    yaw: 32,  pitch: -26, padding: 1.12, isolate_cubes: true, animation: 'animation.triceratops.speak', time: 0.5 },
	{ label: 'Frill Back (180)',         cubes: ['frill'],                                        yaw: 180, pitch: 8,   padding: 1.08, isolate_cubes: true },
	{ label: 'Frill Edge + Horn Prof',   cubes: ['frill|Horn|head'],                              yaw: 96,  pitch: 8,   padding: 1.08, isolate_cubes: true },
	{ label: 'Forelimb Outer/Front',     cubes: ['leftUpperArm|leftLowerArm|leftHand'],           yaw: 35,  pitch: 8,   padding: 1.12, isolate_cubes: true },
	{ label: 'Forelimb Inner/Back',      cubes: ['leftUpperArm|leftLowerArm|leftHand'],           yaw: 225, pitch: 6,   padding: 1.12, isolate_cubes: true },
	{ label: 'Foot Bottom Sole (-80)',   cubes: ['leftFoot|leftHand'],                            yaw: 15,  pitch: -82, padding: 1.15, isolate_cubes: true },
	{ label: 'Hindlimb Outer/Back',      cubes: ['leftThigh|leftLeg|leftFoot'],                   yaw: 145, pitch: 6,   padding: 1.10, isolate_cubes: true },
	{ label: 'Belly & Chin Bottom',      cubes: ['lowerBody|upperBody|neck|beakbottom|head'],     yaw: 20,  pitch: -80, padding: 1.08, isolate_cubes: true },
	{ label: 'Tail & Rump',              cubes: ['tail|lowerBody'],                               yaw: 150, pitch: 12,  padding: 1.08 },
];

async function main() {
	console.log('=== V6 True Pixel-Artistry Triceratops (120/120 unique UV faces!) ===');
	const outBb = path.join(OUT_DIR, 'triceratops_v6.bbmodel');
	const outAse = path.join(OUT_DIR, 'triceratops_v6.aseprite');
	const outPng = path.join(OUT_DIR, 'triceratops_v6.png');
	const origMacro = path.join(OUT_DIR, '00_tri_orig_macro.png');
	const v6Macro = path.join(OUT_DIR, '00_tri_v6_macro.png');
	const orig12 = path.join(OUT_DIR, '01_tri_orig_12angle.png');
	const v612 = path.join(OUT_DIR, '01_tri_v6_12angle.png');
	const origParts = path.join(OUT_DIR, '02_tri_orig_parts.png');
	const v6Parts = path.join(OUT_DIR, '02_tri_v6_parts.png');
	fs.copyFileSync(SRC_MODEL, outBb);

	const ase = await connect(ASE_SERVER, 'tri-v6-ase');
	const bb = await connect(BB_SERVER, 'tri-v6-bb');

	try {
		const sync = parseJson(await ase.callTool({
			name: 'ase_sync_bbmodel',
			arguments: { bbmodel_path: outBb, aseprite_path: outAse, clear_existing: true },
		}));
		const docId = sync.doc.doc_id;
		parseJson(await ase.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				anchors: { hide: ['#271f1a', '#716154', '#dbd0c7'] },
				steps: 4,
				extra_colors: MASTER_PALETTE,
			},
		}));

		const parts = [
			['head_beak_mouth', HEAD_BEAK_MOUTH_FACES],
			['frill_horns', FRILL_HORNS_FACES],
			['torso_neck_tail', TORSO_NECK_TAIL_FACES],
			['limbs_feet', LIMBS_FEET_FACES],
		];
		for (const [name, faces] of parts) {
			const res = parseJson(await ase.callTool({
				name: 'ase_paint_net',
				arguments: { doc_id: docId, strict_size: true, legend: LEGEND, faces },
			}));
			console.log(`  [PART] ${name}: painted ${res.face_count} primary faces (${res.pixels_written} px)`);
		}

		await ase.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId } });
		const metrics = parseJson(await ase.callTool({
			name: 'ase_verify_uv',
			arguments: { doc_id: docId, style_mode: 'hd_painterly_2x' },
		}));
		console.log('\n[VERIFY] V6 TRICERATOPS ALL-FACES AUDIT:');
		console.log(JSON.stringify({
			style_mode: metrics.style_mode,
			coverage_pct: metrics.coverage_pct,
			oob: metrics.uv_audit.out_of_bounds_faces,
			unique_colors: metrics.unique_colors,
			c50_colors: metrics.c50_colors,
			c80_colors: metrics.c80_colors,
			c95_colors: metrics.c95_colors,
			zero_delta_pct: metrics.zero_delta_pct,
			tiny_delta_pct: metrics.tiny_delta_pct,
			mid_delta_pct: metrics.mid_delta_pct,
			crisp_delta_pct: metrics.crisp_delta_pct,
			bold_delta_pct: metrics.bold_delta_pct,
			mean_face_hue_span: metrics.mean_face_hue_span,
			mean_face_val_span: metrics.mean_face_val_span,
			flat_1color_face_count: metrics.flat_1color_face_count,
			max_face_top1_pct: metrics.max_face_top1_pct,
			dominant_color_faces: metrics.dominant_color_faces,
			horizontal_stripe_faces: metrics.horizontal_stripe_faces,
			rest_zone_delta: metrics.rest_zone_delta,
			same_material_mean_delta: metrics.seam_3d_audit.same_material_mean_delta,
			art_warnings: metrics.art_warnings,
		}, null, 2));

		const pushed = parseJson(await ase.callTool({
			name: 'ase_push_bbmodel',
			arguments: { doc_id: docId, bbmodel_path: outBb, png_path: outPng },
		}));

		// Render F&A Original + V6 Macro 4-Shot (560x480!), 12-Angle Full-Body & 12-Shot Isolated/Open-Mouth Part Sheets!
		await bb.callTool({ name: 'bb_project_open', arguments: { path: SRC_MODEL } });
		await bb.callTool({ name: 'bb_viewport_closeup_sheet', arguments: { cols: 2, cell_width: 560, cell_height: 480, shots: MACRO_4_SHOTS, save_path: origMacro } });
		await bb.callTool({ name: 'bb_viewport_closeup_sheet', arguments: { cols: 4, cell_width: 340, cell_height: 280, shots: ORBIT_12_SHOTS, save_path: orig12 } });
		await bb.callTool({ name: 'bb_viewport_closeup_sheet', arguments: { cols: 4, cell_width: 340, cell_height: 280, shots: PART_12_SHOTS, save_path: origParts } });

		parseJson(await bb.callTool({ name: 'bb_project_open', arguments: { path: outBb } }));
		parseJson(await bb.callTool({ name: 'bb_texture_replace', arguments: { path: pushed.png_path } }));
		await bb.callTool({ name: 'bb_viewport_closeup_sheet', arguments: { cols: 2, cell_width: 560, cell_height: 480, shots: MACRO_4_SHOTS, save_path: v6Macro } });
		await bb.callTool({ name: 'bb_viewport_closeup_sheet', arguments: { cols: 4, cell_width: 340, cell_height: 280, shots: ORBIT_12_SHOTS, save_path: v612 } });
		await bb.callTool({ name: 'bb_viewport_closeup_sheet', arguments: { cols: 4, cell_width: 340, cell_height: 280, shots: PART_12_SHOTS, save_path: v6Parts } });

		buildSideBySide(origMacro, v6Macro, 'F&A ORIGINAL — MACRO CLOSE-UPS (560X480)', 'V6 HAND-SCULPTED — MACRO CLOSE-UPS (560X480)', path.join(OUT_DIR, '00_tri_v6_macro_compare.png'));
		buildSideBySide(orig12, v612, 'F&A ORIGINAL — 12 ANGLES', 'V6 HAND-SCULPTED — 12 ANGLES', path.join(OUT_DIR, '01_tri_v6_12angle_compare.png'));
		buildSideBySide(origParts, v6Parts, 'F&A ORIGINAL — 12 PART CLOSE-UPS', 'V6 HAND-SCULPTED — 12 PART CLOSE-UPS', path.join(OUT_DIR, '02_tri_v6_parts_compare.png'));
		buildFaceZoomCompare(
			SRC_MODEL,
			ORIG_PNG,
			outPng,
			[
				'lowerBodyBreathing:east', 'upperBodyBreathing:east',
				'neck:east', 'tail1:east',
				'leftThigh:west', 'leftLeg:west',
				'leftUpperArm:west', 'leftLowerArm:west',
				'frill:south', 'frillL:south',
				'frillL:north', 'frill:east',
				'beak:down', 'beakbottom:up',
				'head:east', 'head:up',
				'leftFoot:north', 'leftFoot:down',
			],
			path.join(OUT_DIR, '03_tri_v6_all_faces_audit.png'),
			11
		);
		console.log('[DONE] V6 Triceratops proofs saved under', OUT_DIR);
	} finally {
		await ase.close();
		await bb.close();
	}
}

main().catch((err) => {
	console.error('[TRI V6 FAIL]', err);
	process.exit(1);
});
