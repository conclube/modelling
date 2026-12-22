import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { drawText, fillRect, makePng, strokeRect } from '../server/region_render.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '../..');
const ASE_SERVER = path.resolve(__dirname, '../server/index.mjs');
const BB_SERVER = path.resolve(WORKSPACE_ROOT, 'blockbench-mcp/server/index.mjs');

const SRC_MODEL = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-assets', 'dinosaur', 'triceratops.bbmodel');
const ORIG_PNG = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-decompiled', 'assets', 'fossil', 'textures', 'entity', 'triceratops', 'triceratops_male.png');
const OUT_DIR = path.resolve(__dirname, '../demo/v3');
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

function buildSideBySide(leftTurnPath, rightTurnPath, leftUvPath, rightUvPath, titleLeft, titleRight, outPath) {
	const lt = PNG.sync.read(fs.readFileSync(leftTurnPath));
	const rt = PNG.sync.read(fs.readFileSync(rightTurnPath));
	const lu = PNG.sync.read(fs.readFileSync(leftUvPath));
	const ru = PNG.sync.read(fs.readFileSync(rightUvPath));

	const pad = 16;
	const header = 34;
	const panelW = Math.max(lt.width, rt.width);
	const uvH = 340;
	const outW = panelW * 2 + pad * 3;
	const outH = header + lt.height + pad + uvH + pad;
	const out = makePng(outW, outH, [16, 19, 25, 255]);

	const blit = (src, dx, dy, maxW, maxH) => {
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
	};

	fillRect(out, 0, 0, outW, header, 18, 22, 30, 255);
	drawText(out, titleLeft, pad + 8, 10, [240, 210, 130, 255], 2);
	drawText(out, titleRight, pad * 2 + panelW + 8, 10, [130, 225, 165, 255], 2);

	blit(lt, pad, header, panelW, lt.height);
	blit(rt, pad * 2 + panelW, header, panelW, rt.height);

	// Bottom row: zoomed nearest-neighbor raw UV textures for brutal pixel comparison!
	const uy = header + lt.height + pad;
	fillRect(out, pad, uy, panelW, uvH, 32, 35, 42, 255);
	fillRect(out, pad * 2 + panelW, uy, panelW, uvH, 32, 35, 42, 255);
	blit(lu, pad + 6, uy + 6, panelW - 12, uvH - 12);
	blit(ru, pad * 2 + panelW + 6, uy + 6, panelW - 12, uvH - 12);
	strokeRect(out, pad, uy, panelW, uvH, 240, 210, 130, 140, 2);
	strokeRect(out, pad * 2 + panelW, uy, panelW, uvH, 130, 225, 165, 140, 2);

	fs.writeFileSync(outPath, PNG.sync.write(out));
}

async function main() {
	console.log('=== V3 Crisp 3D-POV Studio Triceratops ===');
	const outBb = path.join(OUT_DIR, 'triceratops_v3.bbmodel');
	const outAse = path.join(OUT_DIR, 'triceratops_v3.aseprite');
	const outPng = path.join(OUT_DIR, 'triceratops_v3.png');
	const origTurn = path.join(OUT_DIR, '00_tri_orig_turnaround.png');
	fs.copyFileSync(SRC_MODEL, outBb);

	const ase = await connect(ASE_SERVER, 'tri-v3-ase');
	const bb = await connect(BB_SERVER, 'tri-v3-bb');

	try {
		// ── STAGE 1: Sync & Orthographic 3D Blueprint ──
		const sync = parseJson(await ase.callTool({
			name: 'ase_sync_bbmodel',
			arguments: { bbmodel_path: outBb, aseprite_path: outAse, clear_existing: true },
		}));
		const docId = sync.doc.doc_id;
		const bpRaw = await ase.callTool({
			name: 'ase_render_ortho',
			arguments: {
				doc_id: docId,
				mode: 'blueprint',
				views: ['side_right', 'top', 'front', 'bottom'],
				save_path: path.join(OUT_DIR, '00_tri_v3_ortho_blueprint.png'),
			},
		});
		const bpMeta = JSON.parse(bpRaw.content[0].text);
		const sideMeta = bpMeta.views_meta.find((v) => v.view === 'side_right');
		const boxOf = (name) => sideMeta.cube_boxes.find((b) => b.cube === name);
		console.log(`[1] Synced ${sync.texture_size.join('x')}, side_right ortho=${sideMeta.ortho_size.join('x')}`);
		for (const n of ['lowerBodyBreathing', 'upperBodyBreathing', 'neck', 'head', 'beak', 'leftThigh', 'leftLeg', 'leftUpperArm', 'leftLowerArm', 'tail1', 'tail2', 'tail3']) {
			const b = boxOf(n);
			if (b) console.log(`    ${n.padEnd(20)} x=${b.x}..${b.x + b.w - 1} (${b.w})  y=${b.y}..${b.y + b.h - 1} (${b.h})`);
		}

		// ── STAGE 0/2: Curated Crisp F&A Master Palette (Discrete Steps — ZERO Airbrush Fog!) ──
		const DORSAL = ['#332922', '#40342b', '#4f4136', '#5e4e41', '#6d5c4e'];
		const BELLY  = ['#7f6e5f', '#928172', '#a69687', '#b5a595', '#c2b2a2'];
		const MARK   = ['#2a211b', '#382d25', '#493c32', '#5b4c40', '#6e5e50'];
		const FRILL  = ['#3c1614', '#5c201a', '#852820', '#b13726', '#d1562f', '#e3803c'];
		const HORN   = ['#3d342d', '#584e45', '#7c7065', '#a99d8f', '#d6ccbe'];
		const BEAK   = ['#1b1817', '#2b2624', '#403935', '#5a514a'];
		const EYE_EX = ['#d4e33d', '#9fb31f', '#121015', '#fff6dc'];
		const ALL_BODY = [...DORSAL, ...BELLY]; // 10 ordered crisp shades!
		const MASTER_PALETTE = [...DORSAL, ...BELLY, ...MARK, ...FRILL, ...HORN, ...BEAK, ...EYE_EX];

		// Register explicit crisp named ramps in Aseprite palette
		parseJson(await ase.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				anchors: {
					body: [DORSAL[0], DORSAL[3], BELLY[1], BELLY[4]],
					mark: [MARK[0], MARK[2], MARK[4]],
					frill: [FRILL[0], FRILL[3], FRILL[5]],
					horn: [HORN[0], HORN[2], HORN[4]],
					beak: [BEAK[0], BEAK[3]],
				},
				steps: 5,
				extra_colors: MASTER_PALETTE,
			},
		}));
		// Override sprite palette with our exact curated discrete master swatches!
		// Build explicit ramp registry for ase_project_3d shade_ramp & palette_step_ao via anchors
		console.log(`[2] Curated master palette: ${MASTER_PALETTE.length} crisp discrete colors`);

		// ── STAGE 2: Continuous 3D Chain Base Coats (ZERO per-cube seam cliffs!) ──
		const torsoChain = [
			'cube:lowerBodyBreathing', 'cube:upperBodyBreathing',
			'cube:neck', 'cube:head', 'cube:tail1', 'cube:tail2', 'cube:tail3',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: torsoChain,
				colors: ALL_BODY,
				split: 0.42,
				softness: 0.62,
				scale: 1.0,
				seed: 13,
				fill_empty: true,
			},
		}));
		// Continuous hind-limb chain (thigh -> leg -> foot) & fore-limb chain (upperArm -> lowerArm -> hand)
		const hindChain = ['cube:*Thigh', 'cube:*Leg', 'cube:*Foot'];
		const foreChain = ['cube:*UpperArm', 'cube:*LowerArm', 'cube:*Hand'];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: hindChain,
				colors: [...DORSAL.slice(1), ...BELLY.slice(0, 4)],
				split: 0.34,
				softness: 0.62,
				scale: 1.05,
				seed: 23,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: foreChain,
				colors: [...DORSAL.slice(1), ...BELLY.slice(0, 4)],
				split: 0.36,
				softness: 0.62,
				scale: 1.05,
				seed: 31,
				fill_empty: true,
			},
		}));
		// Smooth keratin horns & beak base & dark frill base
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'longitudinal_gradient',
				region: ['cube:leftHorn1', 'cube:leftHorn2', 'cube:rightHorn1', 'cube:rightHorn2', 'cube:noseHorn'],
				colors: HORN,
				axis: 'auto',
				reverse: true,
				scale: 0.65,
				strength: 1.0,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: ['cube:beak', 'cube:beakbottom'],
				colors: [BEAK[0], BEAK[1], BEAK[2], BELLY[1], BELLY[3]],
				split: 0.62,
				softness: 0.45,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: DORSAL[1], region: 'cube:frill*' },
		}));

		// ── STAGE 3: 3D-POV Macro Graphic Composition (Seamless Across Joined Cubes!) ──
		// Continuous gothic scalloped flank arches + tucked bay spots sweeping across neck <-> upperBody <-> lowerBody <-> tail!
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'scalloped_arches',
				region: torsoChain,
				colors: [DORSAL[0], DORSAL[2], BELLY[0], BELLY[1]],
				arch_count: 6,
				arch_height: 0.34,
				spot_colors: [MARK[1], MARK[3]],
				scale: 1.0,
				seed: 19,
			},
		}));
		// Crisp 3D-projected rhythmic pebble spot constellations tucked along warm taupe lower flanks + tail rings!
		const torsoSpots = [];
		const lb = boxOf('lowerBodyBreathing');
		const ub = boxOf('upperBodyBreathing');
		const nk = boxOf('neck');
		const t1 = boxOf('tail1');
		const t2 = boxOf('tail2');
		const t3 = boxOf('tail3');
		if (lb) {
			torsoSpots.push(
				{ kind: 'spot', points: [{ x: lb.x + 2, y: lb.y + 8 }], color: MARK[0], radius: 0.85 },
				{ kind: 'spot', points: [{ x: lb.x + 6, y: lb.y + 10 }], color: MARK[1], radius: 0.75 },
				{ kind: 'spot', points: [{ x: lb.x + 11, y: lb.y + 9 }], color: MARK[0], radius: 0.85 },
				{ kind: 'spot', points: [{ x: lb.x + 4, y: lb.y + 13 }], color: MARK[1], radius: 0.7 },
				{ kind: 'spot', points: [{ x: lb.x + 9, y: lb.y + 13 }], color: MARK[2], radius: 0.65 },
				{ kind: 'spot', points: [{ x: lb.x + 14, y: lb.y + 11 }], color: MARK[1], radius: 0.7 },
			);
		}
		if (ub) {
			torsoSpots.push(
				{ kind: 'spot', points: [{ x: ub.x + 2, y: ub.y + 8 }], color: MARK[0], radius: 0.8 },
				{ kind: 'spot', points: [{ x: ub.x + 6, y: ub.y + 9 }], color: MARK[1], radius: 0.75 },
				{ kind: 'spot', points: [{ x: ub.x + 9, y: ub.y + 11 }], color: MARK[2], radius: 0.65 },
				{ kind: 'spot', points: [{ x: ub.x + 4, y: ub.y + 12 }], color: MARK[1], radius: 0.65 },
			);
		}
		if (nk) {
			torsoSpots.push(
				{ kind: 'spot', points: [{ x: nk.x + 2, y: nk.y + 5 }], color: MARK[1], radius: 0.7 },
				{ kind: 'spot', points: [{ x: nk.x + 6, y: nk.y + 6 }], color: MARK[2], radius: 0.65 },
			);
		}
		// Subtle graphic angled dorsal chevrons down the tail (soft warm taupe edges, zero harsh zebra contrast!)
		for (const tb of [t1, t2, t3]) {
			if (!tb) continue;
			const step = Math.max(4, Math.floor(tb.w / 2));
			for (let sx = tb.x + 1; sx < tb.x + tb.w - 1; sx += step) {
				torsoSpots.push({
					kind: 'polyline',
					points: [{ x: sx, y: tb.y }, { x: sx + 2, y: tb.y + Math.floor(tb.h * 0.58) }],
					color: MARK[1],
					radius: 0.75,
				});
				torsoSpots.push({
					kind: 'polyline',
					points: [{ x: sx + 1, y: tb.y + 1 }, { x: sx + 3, y: tb.y + Math.floor(tb.h * 0.48) }],
					color: BELLY[1],
					radius: 0.5,
				});
			}
		}
		parseJson(await ase.callTool({
			name: 'ase_project_3d',
			arguments: {
				doc_id: docId,
				view: 'side_right',
				region: torsoChain,
				symmetric: true,
				depth_mode: 'all',
				snap_to_palette: false,
				strokes: torsoSpots,
			},
		}));

		// 3D-projected curved muscular thigh CRESCENT saddle + dotted osteoderm arc flowing into spotted shins!
		const hindOrthoRaw = await ase.callTool({
			name: 'ase_render_ortho',
			arguments: { doc_id: docId, region: hindChain, fit_region: true, views: ['side_right'], mode: 'blueprint' },
		});
		const hindBox = JSON.parse(hindOrthoRaw.content[0].text).views_meta[0].ortho_size;
		const [hw, hh] = hindBox;
		parseJson(await ase.callTool({
			name: 'ase_project_3d',
			arguments: {
				doc_id: docId,
				view: 'side_right',
				region: hindChain,
				fit_region: true,
				symmetric: true,
				depth_mode: 'surface',
				snap_to_palette: false,
				strokes: [
					// Sweeping dark muscular haunch crescent across thigh!
					{ kind: 'crescent', center: { x: hw * 0.48, y: hh * 0.28 }, rx: hw * 0.44, ry: hh * 0.28, inner_offset: { dx: -0.5, dy: 2.5 }, inner_scale: 0.72, color: DORSAL[1] },
					// Soft warm taupe highlight echoing the thigh muscle curve
					{ kind: 'curve', points: [{ x: hw * 0.22, y: hh * 0.46 }, { x: hw * 0.50, y: hh * 0.54 }, { x: hw * 0.78, y: hh * 0.44 }], color: BELLY[1], radius: 0.6 },
					// Curved arc of crisp dark pebble spots echoing the haunch!
					{ kind: 'spot', points: [{ x: hw * 0.25, y: hh * 0.38 }], color: MARK[1], radius: 0.8 },
					{ kind: 'spot', points: [{ x: hw * 0.45, y: hh * 0.42 }], color: MARK[2], radius: 0.8 },
					{ kind: 'spot', points: [{ x: hw * 0.66, y: hh * 0.37 }], color: MARK[1], radius: 0.8 },
					{ kind: 'spot', points: [{ x: hw * 0.38, y: hh * 0.58 }], color: MARK[2], radius: 0.7 },
					{ kind: 'spot', points: [{ x: hw * 0.60, y: hh * 0.66 }], color: MARK[3], radius: 0.65 },
					{ kind: 'spot', points: [{ x: hw * 0.42, y: hh * 0.76 }], color: MARK[2], radius: 0.65 },
				],
			},
		}));
		// Fore-limb shoulder crescent + shin spots projected cleanly across upperArm -> lowerArm!
		const foreOrthoRaw = await ase.callTool({
			name: 'ase_render_ortho',
			arguments: { doc_id: docId, region: foreChain, fit_region: true, views: ['side_right'], mode: 'blueprint' },
		});
		const [fw, fh] = JSON.parse(foreOrthoRaw.content[0].text).views_meta[0].ortho_size;
		parseJson(await ase.callTool({
			name: 'ase_project_3d',
			arguments: {
				doc_id: docId,
				view: 'side_right',
				region: foreChain,
				fit_region: true,
				symmetric: true,
				depth_mode: 'surface',
				snap_to_palette: false,
				strokes: [
					{ kind: 'crescent', center: { x: fw * 0.48, y: fh * 0.24 }, rx: fw * 0.40, ry: fh * 0.24, inner_offset: { dx: 0.5, dy: 2.0 }, inner_scale: 0.72, color: DORSAL[0] },
					{ kind: 'spot', points: [{ x: fw * 0.35, y: fh * 0.48 }], color: MARK[1], radius: 0.75 },
					{ kind: 'spot', points: [{ x: fw * 0.60, y: fh * 0.62 }], color: MARK[1], radius: 0.7 },
					{ kind: 'spot', points: [{ x: fw * 0.40, y: fh * 0.76 }], color: MARK[2], radius: 0.65 },
				],
			},
		}));
		console.log('[3] 3D-POV scalloped arches, tail chevrons & thigh/arm crescents projected!');

		// ── STAGE 4: Crisp 2-3 Tone Rest-Zone Micro-Scale Weave (rest_zone_delta ~12-18, zeroΔ >= 25%, tinyΔ <= 5%) ──
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_scale_weave',
				region: [
					'face:lowerBodyBreathing:up', 'face:upperBodyBreathing:up',
					'face:neck:up',
					'face:tail1:up', 'face:tail2:up', 'face:tail3:up',
					'face:*Thigh:up', 'face:*Leg:up', 'face:*Foot:up',
					'face:*UpperArm:up', 'face:*LowerArm:up', 'face:*Hand:up',
				],
				colors: [DORSAL[0], DORSAL[1]],
				scale: 0.6,
				seed: 51,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_scale_weave',
				region: ['face:leftHorn1:up', 'face:rightHorn1:up', 'face:leftHorn2:up', 'face:rightHorn2:up', 'face:noseHorn:up'],
				colors: [HORN[1], HORN[2]],
				scale: 0.65,
				seed: 52,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_scale_weave',
				region: ['face:head:up'],
				colors: [DORSAL[0], DORSAL[1], DORSAL[2]],
				scale: 1.25,
				seed: 53,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_scale_weave',
				region: [
					'face:lowerBodyBreathing:down', 'face:upperBodyBreathing:down',
					'face:neck:down', 'face:tail1:down', 'face:tail2:down', 'face:tail3:down',
					'face:*Thigh:down', 'face:*Leg:down', 'face:*Foot:down',
					'face:*UpperArm:down', 'face:*LowerArm:down', 'face:*Hand:down',
					'face:beakbottom:down', 'face:beakbottom:up',
				],
				colors: [BELLY[1], BELLY[2]],
				scale: 0.6,
				seed: 59,
			},
		}));
		// Keep frill rest strips calm (3 tones on focal south/east/west faces, 2 on down!)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_scale_weave',
				region: [
					'face:frill:south', 'face:frill:east', 'face:frill:west',
					'face:frillL:south', 'face:frillL:east', 'face:frillL:west',
					'face:frillR:south', 'face:frillR:east', 'face:frillR:west',
				],
				colors: [DORSAL[0], DORSAL[1], DORSAL[2]],
				scale: 1.0,
				seed: 67,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_scale_weave',
				region: ['face:frill:down', 'face:frillL:down', 'face:frillR:down'],
				colors: [DORSAL[0], DORSAL[1]],
				scale: 0.65,
				seed: 68,
			},
		}));

		// ── STAGE 5: Unified 3-Panel Crimson Butterfly Frill + Fierce Face + Toes (CRISP PALETTE!) ──
		const fLeg = {
			O: HORN[3], o: HORN[2], D: DORSAL[0], s: DORSAL[2], d: BEAK[0],
			f: FRILL[1], r: FRILL[2], R: FRILL[3], A: FRILL[4], G: FRILL[5],
		};
		const fTopLeg = {
			O: HORN[2], o: HORN[1], D: DORSAL[0], s: DORSAL[1],
		};
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'frill:north',
				mirror_pair: false,
				rows: [
					'oODooDOo',
					'DDsOOsDD',
					'fRrsOsRf',
					'rRAsSsAr',
					'RGAssAGR',
					'RGAOsAGR',
					'rRAsSsAr',
					'rRAdOdRr',
					'rRAsSsRr',
					'fRrsOsRf',
					'fRrDDrrf',
					'ffrDDrrf',
					'DfDssDfD',
					'DDdDDdDD',
				],
				legend: fLeg,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'frillL:north',
				mirror_pair: false, // SHARED with frillR:north — lx=0 OUTER rim, lx=9 INNER seam!
				rows: [
					'OoDoODoODo',
					'oDDDDffffD',
					'ODffrRRRRR',
					'oDfrRAAAAG',
					'ODfrRAdAAA',
					'oDfrRddAGR',
					'ODfrRAAAGr',
					'oDffrRRRRr',
					'ODfffrRRrf',
					'oDsDffrrff',
					'ODssDffffD',
					'oDDDDDDDDD',
				],
				legend: fLeg,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: { doc_id: docId, face: 'frill:up', mirror_pair: false, rows: ['oODooDOo', 'DDsOOsDD'], legend: fTopLeg },
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: { doc_id: docId, face: 'frillL:up', mirror_pair: false, rows: ['OoDoODoODo', 'oDDDDDDsss'], legend: fTopLeg },
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: { doc_id: docId, face: 'frillL:west', mirror_pair: false, rows: ['Oo','oD','OD','oD','OD','oD','OD','oD','OD','oD','OD','oD'], legend: fLeg },
		}));

		// head:east (6x8, mir=true, lx=0 FRONT toward beak!)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head:east',
				mirror_pair: true,
				rows: [
					'DDsDsD',
					'rrbbDD',
					'rWPdrD',
					'RPIrfD',
					'rrrffS',
					'ffMSSM',
					'TTllTT',
					'CCCCCC',
				],
				legend: {
					D: DORSAL[0], s: DORSAL[2], b: BEAK[0],
					r: FRILL[2], R: FRILL[3], f: FRILL[1],
					d: '#241514', W: EYE_EX[3], P: EYE_EX[2], I: EYE_EX[0],
					S: BELLY[0], M: BELLY[1], T: BELLY[2], l: BELLY[3], C: BELLY[4],
				},
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head:north',
				mirror_pair: false,
				rows: [
					'DDDDDDDD',
					'DbDssDbD',
					'fDsrrsDf',
					'rDsRRsDr',
					'RDdRRdDR',
					'fDssssDf',
					'TTTTTTTT',
					'CCCCCCCC',
				],
				legend: {
					D: DORSAL[0], s: DORSAL[2], b: BEAK[0], d: MARK[0],
					r: FRILL[2], R: FRILL[3], f: FRILL[1], T: BELLY[2], C: BELLY[4],
				},
			},
		}));
		// beak:east (10x6, mir=false, lx=0 BACK touching head, lx=9 FRONT tip!)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'beak:east',
				mirror_pair: true,
				rows: [
					'rrrfKKkkkk',
					'rRrn00KKkk',
					'rRf00KKkkk',
					'ffSSMMkkKK',
					'TTllDD00kk',
					'CCCC000000',
				],
				legend: {
					r: FRILL[2], R: FRILL[3], f: FRILL[1],
					n: BEAK[2], '0': BEAK[0], K: BEAK[2], k: BEAK[1], M: BEAK[3], D: BEAK[1],
					S: BELLY[0], T: BELLY[2], l: BELLY[3], C: BELLY[4],
				},
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'beak:up',
				mirror_pair: false,
				rows: [
					'00kk00',
					'0kKKk0',
					'kKKKKk',
					'kKMMKk',
					'kKKKKk',
					'kkKKkk',
					'0kkkk0',
					'0krrk0',
					'dDrrDd',
					'dDDDDd',
				],
				legend: { '0': BEAK[0], k: BEAK[1], K: BEAK[2], M: BEAK[3], r: FRILL[1], d: DORSAL[0], D: DORSAL[1] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'beak:north',
				mirror_pair: false,
				rows: ['kKKKKk', 'kKWWKk', 'kKWWKk', 'kKKKKk', 'kK00Kk', '000000'],
				legend: { k: BEAK[1], K: BEAK[2], W: HORN[2], '0': BEAK[0] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'beakbottom:east',
				mirror_pair: true,
				rows: ['000000KKkk', 'CCCCCCCCll'],
				legend: { '0': BEAK[0], K: BEAK[2], k: BEAK[1], C: BELLY[4], l: BELLY[2] },
			},
		}));
		// Grounded warm-taupe 3-toe dinosaur feet/hands (no busy checkerboard ankle!)
		const toeLeg = { a: BELLY[0], B: BELLY[1], s: BELLY[2], K: HORN[3], k: HORN[2], '0': MARK[1], D: BELLY[0] };
		for (const fName of ['leftFoot:north', 'leftHand:north']) {
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: { doc_id: docId, face: fName, mirror_pair: true, rows: ['aBBBBa', 'BssssB', 'K0KK0K', 'kDkKDk'], legend: toeLeg },
			}));
		}
		for (const fName of ['leftFoot:south', 'leftHand:south']) {
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: { doc_id: docId, face: fName, mirror_pair: true, rows: ['aBBBBa', 'BBssBB', 'B0BB0B', 'DDDDDD'], legend: toeLeg },
			}));
		}
		for (const fName of ['leftFoot:east', 'leftHand:east']) {
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: { doc_id: docId, face: fName, mirror_pair: true, rows: ['aB', 'sB', 'K0', 'kD'], legend: toeLeg },
			}));
		}

		// ── STAGE 6: Crisp Stepped Crevice AO (`palette_step_ao`) + Curated Palette Quantize! ──
		parseJson(await ase.callTool({
			name: 'ase_bake_3d_shading',
			arguments: {
				doc_id: docId,
				region: { include: 'mapped', exclude: ['cube:head', 'cube:beak', 'cube:frill'] },
				mode: 'palette_step_ao',
				crevice_only: true,
				ao_strength: 0.25,
				ao_distance: 4.5,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_quantize',
			arguments: { doc_id: docId, region: 'mapped', colors: MASTER_PALETTE, preserve_high_contrast: true },
		}));

		// ── STAGE 7: Telemetry + Ortho + Turnaround + Side-by-Side Proof! ──
		await ase.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId } });
		const metrics = parseJson(await ase.callTool({ name: 'ase_verify_uv', arguments: { doc_id: docId } }));
		console.log('\n[VERIFY] V3 TRICERATOPS TELEMETRY:');
		console.log(JSON.stringify({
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
			avg_saturation: metrics.avg_saturation,
			avg_value: metrics.avg_value,
			rest_zone_delta: metrics.rest_zone_delta,
			avg_run_x: metrics.avg_run_x,
			flank_run_x: metrics.flank_run_x,
			seam_3d_audit: metrics.seam_3d_audit,
			art_warnings: metrics.art_warnings,
		}, null, 2));

		await ase.callTool({
			name: 'ase_render_ortho',
			arguments: { doc_id: docId, mode: 'textured', views: ['side_right', 'top', 'front', 'bottom'], save_path: path.join(OUT_DIR, '01_tri_v3_ortho_textured.png') },
		});
		await ase.callTool({
			name: 'ase_preview',
			arguments: { doc_id: docId, size: 780, show_uv: true, save_path: path.join(OUT_DIR, '02_tri_v3_uv_preview.png') },
		});

		const pushed = parseJson(await ase.callTool({
			name: 'ase_push_bbmodel',
			arguments: { doc_id: docId, bbmodel_path: outBb, png_path: outPng },
		}));
		// Render original F&A Triceratops turnaround (read-only) & V3 turnaround!
		await bb.callTool({ name: 'bb_project_open', arguments: { path: SRC_MODEL } });
		await bb.callTool({ name: 'bb_viewport_turnaround', arguments: { views: 4, cell_width: 480, cell_height: 360, save_path: origTurn } });

		parseJson(await bb.callTool({ name: 'bb_project_open', arguments: { path: outBb } }));
		parseJson(await bb.callTool({ name: 'bb_texture_replace', arguments: { path: pushed.png_path } }));
		const v3Turn = path.join(OUT_DIR, '03_tri_v3_turnaround.png');
		await bb.callTool({ name: 'bb_viewport_turnaround', arguments: { views: 4, cell_width: 480, cell_height: 360, save_path: v3Turn } });

		const cmpPath = path.join(OUT_DIR, '04_tri_orig_vs_v3_compare.png');
		buildSideBySide(origTurn, v3Turn, ORIG_PNG, outPng, 'F&A ORIGINAL TRICERATOPS', 'V3 CRISP 3D-POV TRICERATOPS', cmpPath);
		console.log('[DONE] Saved V3 Triceratops + Side-by-Side Comparison ->', cmpPath);
	} finally {
		await ase.close();
		await bb.close();
	}
}

main().catch((err) => {
	console.error('[TRI V3 FAIL]', err);
	process.exit(1);
});
