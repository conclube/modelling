import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '../..');
const ASE_SERVER = path.resolve(__dirname, '../server/index.mjs');
const BB_SERVER = path.resolve(WORKSPACE_ROOT, 'blockbench-mcp/server/index.mjs');

const SRC_MODEL = path.join(
	WORKSPACE_ROOT,
	'assets',
	'FossilsArcheologyRevival',
	'FossilsArcheologyRevival-assets',
	'dinosaur',
	'triceratops.bbmodel'
);
const OUT_DIR = path.resolve(__dirname, '../demo/v2');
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

async function main() {
	console.log('=== V2 Studio-Grade Painterly Triceratops (8-Layer Aseprite Pipeline) ===');
	const outBb = path.join(OUT_DIR, 'triceratops_v2.bbmodel');
	const outAse = path.join(OUT_DIR, 'triceratops_v2.aseprite');
	const outPng = path.join(OUT_DIR, 'triceratops_v2.png');
	fs.copyFileSync(SRC_MODEL, outBb);

	const ase = await connect(ASE_SERVER, 'tri-v2-ase');
	const bb = await connect(BB_SERVER, 'tri-v2-bb');

	try {
		// ── STAGE 1: Sync & Audit UV / Orientation ──
		const sync = parseJson(await ase.callTool({
			name: 'ase_sync_bbmodel',
			arguments: { bbmodel_path: outBb, aseprite_path: outAse, clear_existing: true },
		}));
		const docId = sync.doc.doc_id;
		console.log(`[1] Synced ${sync.texture_size[0]}x${sync.texture_size[1]}px, ${sync.faces} faces, oob=${sync.uv_audit.out_of_bounds_faces}`);

		// Check frillL lateral face orientations to be 100% certain which side is outer!
		const frillInfo = parseJson(await ase.callTool({
			name: 'ase_region_list',
			arguments: { doc_id: docId, filter: 'cube:frill*' },
		}));
		for (const f of frillInfo.faces.filter((x) => /north|up|east|west/.test(x.face))) {
			console.log(`    ${f.id.padEnd(16)} rect=(${f.rect.x},${f.rect.y} ${f.rect.w}x${f.rect.h}) mir=${f.mirrored} pair=${f.mirror_pair}`);
		}

		// ── STAGE 2: Build F&A-Calibrated Multi-Anchor OKLCH Bridge Ramps ──
		// Original rich warm/cool palette: roasted umber -> warm bronze-taupe -> sunlit sandstone-cream
		// Paired with deep burnt-crimson -> ember-gold display frill/face mask + chartreuse-amber eye!
		const palRes = parseJson(await ase.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				anchors: {
					body: ['#342a22', '#826e58', '#e0d2bc'],     // warm roasted umber -> bronze-taupe -> sandstone-cream
					frill: ['#3a1814', '#aa3023', '#e27d34'],    // vivid burnt crimson -> ember display organ
					horn: ['#3c332b', '#827668', '#ded3c2'],     // weathered keratin bone ivory
					beak: ['#1c1817', '#443c35', '#73685d'],     // smoky charcoal-obsidian beak/clefts
				},
				steps: 14,
				harmonize_tint: '#4a3f32',
				harmonize_amount: 0.08,
				extra_colors: ['#d8e246', '#a8b824', '#121015', '#fff6dc', '#e8dfd0'],
			},
		}));
		const BODY = palRes.ramps.body.colors;       // 0 darkest .. 13 brightest
		const FRILL = palRes.ramps.frill.colors;     // 0 deep umber-crimson .. 13 bright ember-gold
		const HORN = palRes.ramps.horn.colors;       // 0 dark root .. 13 pale ivory tip
		const BEAK = palRes.ramps.beak.colors;       // 0 deep obsidian .. 13 worn ridge
		const LEG_BODY = BODY.slice(1, 12);          // Grounded legs (no stark white socks!)
		await ase.callTool({
			name: 'ase_palette_preview',
			arguments: { doc_id: docId, save_path: path.join(OUT_DIR, '01_tri_v2_palette.png') },
		});
		console.log(`[2] Palette built: BODY=${BODY[0]}..${BODY[13]}, FRILL=${FRILL[0]}..${FRILL[13]}`);

		// Set up clean non-destructive 8-layer Aseprite stack!
		await ase.callTool({ name: 'ase_layer_manage', arguments: { doc_id: docId, action: 'update', target: 'Base', new_name: 'L1_Base_Countershade' } });
		for (const [name, blend, opacity] of [
			['L2_Tactile_Surface', 'NORMAL', 235],
			['L3_Macro_Markings', 'NORMAL', 240],
			['L4_MultiCube_Display', 'NORMAL', 255],
			['L5_Head_Anatomy', 'NORMAL', 255],
			['L6_Lighting_Glaze', 'NORMAL', 220],
		]) {
			await ase.callTool({ name: 'ase_layer_manage', arguments: { doc_id: docId, action: 'create', name, blend_mode: blend, opacity } });
		}

		// ── STAGE 3: L1_Base_Countershade (drip_countershade, zero horizontal banding!) ──
		const torsoAndTail = [
			'cube:lowerBodyBreathing', 'cube:upperBodyBreathing',
			'cube:neck', 'cube:head', 'cube:tail*',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'drip_countershade',
				region: torsoAndTail,
				colors: BODY,
				split: 0.40,
				softness: 0.44,
				drip_depth: 0.42,
				scale: 1.18,
				strength: 1.0,
				seed: 17,
				fill_empty: true,
				snap_to_palette: false,
			},
		}));
		const limbs = ['cube:*Thigh', 'cube:*Leg', 'cube:*UpperArm', 'cube:*LowerArm'];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'drip_countershade',
				region: limbs,
				colors: BODY.slice(1, 13),
				split: 0.36,
				softness: 0.50,
				drip_depth: 0.34,
				scale: 1.25,
				strength: 1.0,
				seed: 29,
				fill_empty: true,
				snap_to_palette: false,
			},
		}));
		// Frill rear/sides base + keratin horns + grounded feet & dark beak base
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, layer: 'L1_Base_Countershade', fill_region: true, color: BODY[1], region: 'cube:frill*' },
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'longitudinal_gradient',
				region: ['cube:leftHorn1', 'cube:leftHorn2', 'cube:rightHorn1', 'cube:rightHorn2', 'cube:noseHorn'],
				colors: HORN,
				axis: 'auto',
				reverse: true,
				scale: 0.65,
				strength: 1.0,
				fill_empty: true,
				snap_to_palette: false,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'drip_countershade',
				region: ['cube:*Foot', 'cube:*Hand'],
				colors: [BODY[3], BODY[4], BODY[5], BODY[6], BODY[7], BODY[8]],
				split: 0.52,
				softness: 0.65,
				drip_depth: 0.25,
				scale: 1.2,
				strength: 1.0,
				seed: 33,
				fill_empty: true,
				snap_to_palette: false,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'drip_countershade',
				region: ['cube:beak', 'cube:beakbottom'],
				colors: [BEAK[2], BEAK[3], BEAK[5], BEAK[7], BODY[9], BODY[11]],
				split: 0.62,
				softness: 0.62,
				drip_depth: 0.20,
				scale: 1.1,
				strength: 1.0,
				seed: 47,
				fill_empty: true,
				snap_to_palette: false,
			},
		}));
		console.log('[3] L1_Base_Countershade complete');

		// ── STAGE 4: L2_Tactile_Surface (cylindrical spine/sternum rest zones + diagonal hide grain!) ──
		// Top dorsal rest zones (spine dark midline -> subtle diagonal lift toward shoulders)
		const topRest = [
			'face:lowerBodyBreathing:up', 'face:upperBodyBreathing:up',
			'face:neck:up', 'face:head:up', 'face:beak:up',
			'face:tail1:up', 'face:tail2:up', 'face:tail3:up',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L2_Tactile_Surface',
				pattern: 'tactile_hide',
				region: topRest,
				colors: [BODY[0], BODY[1], BODY[2], BODY[4]],
				scale: 1.15,
				strength: 0.94,
				seed: 51,
				as_glaze_layer: true,
				snap_to_palette: false,
			},
		}));
		// Bottom belly rest zones (bright sternum midline -> subtle diagonal shadow toward outer belly)
		const botRest = [
			'face:lowerBodyBreathing:down', 'face:upperBodyBreathing:down',
			'face:neck:down', 'face:beakbottom:down', 'face:beakbottom:up',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L2_Tactile_Surface',
				pattern: 'tactile_hide',
				region: botRest,
				colors: [BODY[8], BODY[10], BODY[11], BODY[12], BODY[13]],
				scale: 1.15,
				strength: 0.92,
				seed: 59,
				as_glaze_layer: true,
				snap_to_palette: false,
			},
		}));
		// Calm tactile dark hide on ALL hidden rear & side frill backing faces (eliminates flat LOW_DETAIL_FOCAL!)
		const frillRear = [
			'face:frill:south', 'face:frill:down', 'face:frill:east', 'face:frill:west',
			'face:frillL:south', 'face:frillL:down', 'face:frillL:east', 'face:frillL:west',
			'face:frillR:south', 'face:frillR:down', 'face:frillR:east', 'face:frillR:west',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L2_Tactile_Surface',
				pattern: 'tactile_hide',
				region: frillRear,
				colors: [BODY[0], BODY[2], BODY[4]],
				scale: 1.15,
				strength: 0.95,
				seed: 67,
				as_glaze_layer: true,
				snap_to_palette: false,
			},
		}));
		// Subtle diagonal pebbled micro-grain glazed over flanks, thighs, legs & tail to break ALL horizontal strips
		const flankAndLegFaces = [
			'face:lowerBodyBreathing:east', 'face:lowerBodyBreathing:west',
			'face:upperBodyBreathing:east', 'face:upperBodyBreathing:west',
			'face:lowerBodyBreathing:north', 'face:lowerBodyBreathing:south',
			'face:upperBodyBreathing:north', 'face:upperBodyBreathing:south',
			'face:neck:east', 'face:neck:west',
			'face:tail1:east', 'face:tail1:west',
			'face:tail2:east', 'face:tail2:west',
			'face:tail3:east', 'face:tail3:west',
			'face:leftThigh:east', 'face:leftThigh:west', 'face:leftThigh:north', 'face:leftThigh:south',
			'face:rightThigh:east', 'face:rightThigh:west', 'face:rightThigh:north', 'face:rightThigh:south',
			'face:leftLeg:east', 'face:leftLeg:west', 'face:leftLeg:north', 'face:leftLeg:south',
			'face:rightLeg:east', 'face:rightLeg:west', 'face:rightLeg:north', 'face:rightLeg:south',
			'face:leftUpperArm:east', 'face:leftUpperArm:west', 'face:leftUpperArm:north',
			'face:rightUpperArm:east', 'face:rightUpperArm:west', 'face:rightUpperArm:north',
			'face:leftLowerArm:east', 'face:leftLowerArm:west', 'face:leftLowerArm:north',
			'face:rightLowerArm:east', 'face:rightLowerArm:west', 'face:rightLowerArm:north',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L2_Tactile_Surface',
				pattern: 'tactile_hide',
				region: flankAndLegFaces,
				colors: [BODY[2], BODY[4], BODY[6], BODY[8], BODY[10]],
				scale: 1.25,
				strength: 0.34,
				seed: 71,
				as_glaze_layer: true,
				snap_to_palette: false,
			},
		}));
		console.log('[4] L2_Tactile_Surface complete');

		// ── STAGE 5: L3_Macro_Markings (Bold AA-haloed pebble spots, tail chevrons, curved haunch muscle sweeps!) ──
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L3_Macro_Markings',
				pattern: 'pebble_spots',
				region: flankAndLegFaces,
				colors: [BODY[0], BODY[3], BODY[11]],
				band_center: 0.54,
				band_width: 0.56,
				scale: 0.92,
				strength: 0.98,
				seed: 83,
				as_glaze_layer: true,
				snap_to_palette: false,
			},
		}));
		// Hand-composed F&A-style pebble spot constellations + dorsal tail band accents on side silhouettes!
		for (const [fName, spots] of [
			['lowerBodyBreathing:east', [[2, 7, 0.9], [6, 9, 0.85], [10, 8, 0.9], [13, 11, 0.8], [4, 12, 0.8], [9, 12, 0.85], [1, 10, 0.75], [14, 7, 0.8]]],
			['upperBodyBreathing:east', [[2, 7, 0.85], [5, 10, 0.9], [8, 8, 0.85], [10, 11, 0.75], [3, 11, 0.75]]],
			['neck:east', [[2, 5, 0.8], [5, 6, 0.85], [7, 4, 0.75]]],
			['leftLeg:east', [[1, 3, 0.8], [2, 6, 0.8], [1, 8, 0.75]]],
			['leftLowerArm:east', [[1, 3, 0.8], [2, 5, 0.75]]],
			['tail1:east', [[2, 4, 0.85], [6, 5, 0.8], [9, 3, 0.85]]],
		]) {
			parseJson(await ase.callTool({
				name: 'ase_paint_strokes',
				arguments: {
					doc_id: docId,
					layer: 'L3_Macro_Markings',
					face: fName,
					mirror_pair: true,
					strokes: spots.map(([x, y, r]) => ({
						kind: 'spot', points: [{ x, y }], color: BODY[0], opacity: 0.78, radius: r, feather: 0.45,
					})),
				},
			}));
		}
		// Bold dorsal V-chevrons / banded rhythm along tail & upper rump (classic dinosaur silhouette!)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L3_Macro_Markings',
				pattern: 'dorsal_chevrons',
				region: ['cube:tail1', 'cube:tail2', 'cube:tail3'],
				colors: [BODY[0], BODY[3]],
				scale: 1.35,
				strength: 0.95,
				seed: 91,
				as_glaze_layer: true,
				snap_to_palette: false,
			},
		}));
		// Painterly diagonal muscle/haunch sweep across thighs (`leftThigh:east` mirrored automatically!)
		parseJson(await ase.callTool({
			name: 'ase_paint_strokes',
			arguments: {
				doc_id: docId,
				layer: 'L3_Macro_Markings',
				face: 'leftThigh:east',
				mirror_pair: true,
				strokes: [
					{ kind: 'curve', points: [{ x: 1, y: 1 }, { x: 5, y: 5 }, { x: 7, y: 10 }], color: BODY[1], opacity: 0.52, radius: 1.1, feather: 0.55 },
					{ kind: 'curve', points: [{ x: 2, y: 2 }, { x: 6, y: 6 }, { x: 8, y: 10 }], color: BODY[10], opacity: 0.30, radius: 0.85, feather: 0.60 },
					{ kind: 'spot', points: [{ x: 3, y: 7 }], color: BODY[1], opacity: 0.72, radius: 0.8, feather: 0.45 },
					{ kind: 'spot', points: [{ x: 2, y: 9 }], color: BODY[0], opacity: 0.68, radius: 0.7, feather: 0.45 },
					{ kind: 'spot', points: [{ x: 6, y: 3 }], color: BODY[1], opacity: 0.68, radius: 0.75, feather: 0.45 },
				],
			},
		}));
		// Sculpted upper-arm shoulder sweep
		parseJson(await ase.callTool({
			name: 'ase_paint_strokes',
			arguments: {
				doc_id: docId,
				layer: 'L3_Macro_Markings',
				face: 'leftUpperArm:east',
				mirror_pair: true,
				strokes: [
					{ kind: 'curve', points: [{ x: 0, y: 1 }, { x: 3, y: 4 }, { x: 5, y: 7 }], color: BODY[1], opacity: 0.48, radius: 0.9, feather: 0.55 },
					{ kind: 'spot', points: [{ x: 2, y: 6 }], color: BODY[1], opacity: 0.65, radius: 0.7, feather: 0.45 },
				],
			},
		}));
		console.log('[5] L3_Macro_Markings complete');

		// ── STAGE 6: L4_MultiCube_Display (Unified sweeping flame-crescent frill — OUTER rim verified!) ──
		// VERIFIED:
		//   frill:north  (8x14): ly=0 TOP outer rim, lx=0..7 center panel
		//   frillL:north (10x12, SHARED with frillR:north!): lx=0 OUTER rim, lx=9 INNER seam touching frill:north, ly=0 TOP outer rim!
		const frillCenterLegend = {
			'.': 'skip',
			O: HORN[11],   // bright osteoderm bone stud
			o: HORN[7],    // weathered osteoderm base
			D: BODY[0],    // dark structural ridge/frame
			d: '#1b1615cc',// recessed shadow
			r: FRILL[4],   // dark crimson feather edge
			R: FRILL[7],   // vivid burnt crimson body
			A: FRILL[10],  // warm ember-coral glow
			G: FRILL[12],  // glowing amber-gold heart
			f: '#3a1b1799',// soft feathered crimson wash
			s: BODY[2],    // tactile vertebral stud base
		};
		// Center frill (`frill:north`, 8x14): segmented vertebral spine ridge + sweeping paired crimson flames connecting into wings!
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L4_MultiCube_Display',
				face: 'frill:north',
				mirror_pair: false,
				blend: 'alpha',
				rows: [
					'oODooDOo', // scalloped outer top osteoderms
					'DDsOOsDD',
					'fRrsOsRf', // central vertebral ridge starts
					'rRAsSsAr',
					'RGAssAGR', // luminous crest flares outward seamlessly to wings!
					'RGAOsAGR',
					'rRAsSsAr',
					'rRAdOdRr',
					'rRAsSsRr',
					'fRrsOsRf',
					'fRrDDrrf',
					'ffrDDrrf',
					'.fdDDdf.',
					'..dddd..',
				],
				legend: frillCenterLegend,
			},
		}));
		// Soft painterly crimson glow washes bridging seam between `frill:north` and `frillL:north`!
		parseJson(await ase.callTool({
			name: 'ase_paint_strokes',
			arguments: {
				doc_id: docId,
				layer: 'L4_MultiCube_Display',
				face: 'frill:north',
				mirror_pair: false,
				strokes: [
					{ kind: 'curve', points: [{ x: 0, y: 5 }, { x: 2, y: 4 }, { x: 2, y: 9 }], color: FRILL[9], opacity: 0.35, radius: 1.3, feather: 0.65 },
					{ kind: 'curve', points: [{ x: 7, y: 5 }, { x: 5, y: 4 }, { x: 5, y: 9 }], color: FRILL[9], opacity: 0.35, radius: 1.3, feather: 0.65 },
				],
			},
		}));
		// Wing frill (`frillL:north` 10x12, SHARED with `frillR:north`!):
		//   lx=0 is OUTER rim (osteoderms!), lx=9 is INNER seam (joins seamlessly to frill:north's crimson flare!)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L4_MultiCube_Display',
				face: 'frillL:north',
				mirror_pair: false, // SHARED UV — NEVER double-mirror!
				blend: 'alpha',
				rows: [
					'OoDoODoODo', // alternating scalloped top outer rim!
					'oDDDDffff.',
					'ODffrRRRRR', // sweeping crimson flare connects straight into frill:north!
					'oDfrRAAAAG',
					'ODfrRAdAAA', // dark teardrop inner fenestra shadow cavity (`d`)!
					'oDfrRddAGR',
					'ODfrRAAAGr',
					'oDffrRRRRr',
					'ODfffrRRrf',
					'oD..ffrrff',
					'OD...ffff.',
					'oD........',
				],
				legend: frillCenterLegend,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_strokes',
			arguments: {
				doc_id: docId,
				layer: 'L4_MultiCube_Display',
				face: 'frillL:north',
				mirror_pair: false,
				strokes: [
					// Soft sweeping flame-crescent feathering across wing
					{ kind: 'curve', points: [{ x: 3, y: 7 }, { x: 6, y: 3 }, { x: 9, y: 5 }], color: FRILL[11], opacity: 0.32, radius: 1.4, feather: 0.72 },
					{ kind: 'spot', points: [{ x: 5.5, y: 4.5 }], color: '#1a1112', opacity: 0.48, radius: 1.0, feather: 0.45 },
				],
			},
		}));
		// Frill outer top rim trim (`frill:up`, `frillL:up`)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L4_MultiCube_Display',
				face: 'frill:up',
				mirror_pair: false,
				rows: ['oODooDOo', 'DDsOOsDD'],
				legend: frillCenterLegend,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L4_MultiCube_Display',
				face: 'frillL:up',
				mirror_pair: false,
				rows: ['OoDoODoODo', 'oDDDDDDddd'],
				legend: frillCenterLegend,
			},
		}));
		// Also add crisp dark osteoderm trim to outer lateral edge of frillL (`frillL:west` is outer x=-3.6!)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L4_MultiCube_Display',
				face: 'frillL:west',
				mirror_pair: false,
				rows: [
					'Oo', 'oD', 'OD', 'oD', 'OD', 'oD', 'OD', 'oD', 'OD', 'oD', 'OD', 'oD',
				],
				legend: frillCenterLegend,
			},
		}));
		console.log('[6] L4_MultiCube_Display complete (verified outer rim & seamless butterfly flare!)');

		// ── STAGE 7: L5_Head_Anatomy (Compact 2x2 fierce chartreuse eye + continuous crimson mask -> beak nostril + dappled toes!) ──
		// head:east (6x8, mir=true, lx=0 is FRONT toward beak!)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'head:east',
				mirror_pair: true,
				blend: 'alpha',
				rows: [
					'......', // keep tactile dark brow crown from L1/L2!
					'rrbb..', // overhanging dark brow ridge + crimson temple flare
					'rWPdr.', // compact fierce 2x2 eye: top-front glint + pupil + recessed lid
					'RPIrf.', // chartreuse-amber iris + continuous crimson cheek mask!
					'rrrff.', // crimson sweeps straight onto beak:east (`lx=0`)
					'ff....', // soft feather into mottled jaw
					'......', // preserve warm cream lower jaw from L1/L2!
					'......',
				],
				legend: {
					'.': 'skip',
					b: '#1d1a19dd',
					r: '#9e2e23bb',
					R: '#bd3f2bcc',
					f: '#75251e77',
					d: '#1f1819cc',
					W: '#fff7de',
					P: '#121015',
					I: '#d8e048',
				},
			},
		}));
		// head:north (8x8): subtle nasal crest + delicate crimson brow flares
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'head:north',
				mirror_pair: false,
				blend: 'alpha',
				rows: [
					'........',
					'.b....b.',
					'f..ss..f',
					'rf.rr.fr',
					'Rf.RR.fR',
					'f..dd..f',
					'........',
					'........',
				],
				legend: {
					'.': 'skip',
					b: '#1f1c1aaa',
					s: '#3a322caa',
					r: '#9e2e2399',
					R: '#bd3f2baa',
					f: '#6e282066',
					d: '#2c2521aa',
				},
			},
		}));
		// beak:east (10x6, mir=false, lx=0 is BACK touching head, lx=9 is FRONT tip!)
		// Continuous crimson mask wraps nostril -> smoky charcoal-obsidian hooked keratin beak tip!
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'beak:east',
				mirror_pair: true,
				blend: 'alpha',
				rows: [
					'rrrfKKkkkk', // upper snout bridge -> dark keratin hook
					'rRrn00KKkk', // crimson mask wraps recessed nostril (n/0)!
					'rRf00KKkkk', // lower nostril recess + beak ridge
					'ff..MMkkKK', // mottled cheek transition -> sharp lip curve
					'....DD00kk', // sculpted upper lip line
					'.....00000', // crisp dark mouth separation edge
				],
				legend: {
					'.': 'skip',
					r: '#9e2e23cc',
					R: '#bd3f2bdd',
					f: '#6e251e77',
					n: '#2d2624cc',
					'0': '#161314ee',
					K: '#463f3add',
					k: '#272322ee',
					M: '#6e645aaa',
					D: '#2a2523cc',
				},
			},
		}));
		// beak:north (6x6): crisp keratin ridge & highlight bevel + dark mouth edge
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'beak:north',
				mirror_pair: false,
				blend: 'alpha',
				rows: [
					'kKKKKk',
					'kKWWKk',
					'kKWWKk',
					'kKKKKk',
					'kK00Kk',
					'000000',
				],
				legend: {
					k: BEAK[1] + 'ee',
					K: BEAK[4] + 'dd',
					W: HORN[6] + 'cc',
					'0': '#151213ee',
				},
			},
		}));
		// beakbottom:east (10x2): subtle dark inner jaw line melting into cream throat
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'beakbottom:east',
				mirror_pair: true,
				blend: 'alpha',
				rows: [
					'000000KKkk',
					'......ffff',
				],
				legend: { '.': 'skip', '0': '#1b1718dd', K: BEAK[4] + 'cc', k: BEAK[2] + 'dd', f: '#b8aa9666' },
			},
		}));
		// Organically dappled 3-toe keratin pads on feet & hands (zero flat horizontal slipper stripes!)
		const toeLegend = {
			'.': 'skip',
			a: '#2b252066',
			H: HORN[10] + 'ee',
			h: HORN[7] + 'dd',
			'0': '#1e1917ee',
			d: '#362e29aa',
		};
		for (const fName of ['leftFoot:north', 'leftHand:north']) {
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: {
					doc_id: docId,
					layer: 'L5_Head_Anatomy',
					face: fName,
					mirror_pair: true,
					blend: 'alpha',
					rows: [
						'.a..a.',
						'a.dd.a',
						'H0HH0H',
						'h0hh0h',
					],
					legend: toeLegend,
				},
			}));
		}
		for (const fName of ['leftFoot:east', 'leftHand:east']) {
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: {
					doc_id: docId,
					layer: 'L5_Head_Anatomy',
					face: fName,
					mirror_pair: true,
					blend: 'alpha',
					rows: [
						'.a',
						'd.',
						'H.',
						'hd',
					],
					legend: toeLegend,
				},
			}));
		}
		console.log('[7] L5_Head_Anatomy complete');

		// ── STAGE 8: L6_Lighting_Glaze (Crevice AO overlay layer) + L7 Manual AA ──
		parseJson(await ase.callTool({
			name: 'ase_bake_3d_shading',
			arguments: {
				doc_id: docId,
				region: { include: 'mapped', exclude: ['cube:head', 'cube:beak', 'cube:frill'] },
				mode: 'overlay_layer',
				target_layer: 'L6_Lighting_Glaze',
				crevice_only: true,
				ao_strength: 0.24,
				ao_distance: 4.5,
				shadow_tint: '#241e26',
			},
		}));
		// Subtle manual AA on body flanks & frill wings ONLY on L4_MultiCube_Display & L3_Macro_Markings (preserves eyes/nostrils/rest grain!)
		// Note: apply via flattened composite check — run on L4_MultiCube_Display to soften frill curve jaggies without mutating L1/L2!
		parseJson(await ase.callTool({
			name: 'ase_outline',
			arguments: {
				doc_id: docId,
				layer: 'L4_MultiCube_Display',
				mode: 'manual_aa',
				region: ['face:frill:north', 'face:frillL:north'],
				threshold: 44,
				strength: 0.34,
			},
		}));
		console.log('[8] L6_Lighting_Glaze + L7_Manual_AA complete');

		// ── Verification Telemetry & Visual Proofs ──
		await ase.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId } });
		const metrics = parseJson(await ase.callTool({ name: 'ase_verify_uv', arguments: { doc_id: docId } }));
		console.log('\n[VERIFY] V2 TRICERATOPS TELEMETRY:');
		console.log(JSON.stringify({
			coverage_pct: metrics.coverage_pct,
			oob: metrics.uv_audit.out_of_bounds_faces,
			unique_colors: metrics.unique_colors,
			avg_saturation: metrics.avg_saturation,
			avg_value: metrics.avg_value,
			avg_neighbor_delta: metrics.avg_neighbor_delta,
			rest_zone_delta: metrics.rest_zone_delta,
			avg_run_x: metrics.avg_run_x,
			avg_run_y: metrics.avg_run_y,
			flank_run_x: metrics.flank_run_x,
			flank_anisotropy: metrics.flank_anisotropy,
			d2_d1_ratio: metrics.d2_d1_ratio,
			orphan_pct: metrics.orphan_pct,
			worst_banding_faces: metrics.worst_banding_faces,
			flat_rest_faces: metrics.flat_rest_faces,
			low_detail_focals: metrics.low_detail_focals,
			art_warnings: metrics.art_warnings,
		}, null, 2));

		await ase.callTool({
			name: 'ase_preview',
			arguments: { doc_id: docId, size: 780, show_uv: true, save_path: path.join(OUT_DIR, '02_tri_v2_uv_preview.png') },
		});
		await ase.callTool({
			name: 'ase_inspect_region',
			arguments: {
				doc_id: docId,
				region: ['face:head:east', 'face:head:west', 'face:beak:east', 'face:frill:north', 'face:frillL:north', 'face:lowerBodyBreathing:up', 'face:lowerBodyBreathing:down', 'face:leftFoot:north'],
				save_path: path.join(OUT_DIR, '03_tri_v2_focal_inspect.png'),
			},
		});

		const pushed = parseJson(await ase.callTool({
			name: 'ase_push_bbmodel',
			arguments: { doc_id: docId, bbmodel_path: outBb, png_path: outPng },
		}));
		parseJson(await bb.callTool({ name: 'bb_project_open', arguments: { path: outBb } }));
		parseJson(await bb.callTool({ name: 'bb_texture_replace', arguments: { path: pushed.png_path } }));
		await bb.callTool({
			name: 'bb_viewport_turnaround',
			arguments: { views: 4, cell_width: 480, cell_height: 360, save_path: path.join(OUT_DIR, '04_tri_v2_turnaround.png') },
		});
		console.log('[DONE] Saved all V2 Triceratops assets & renders ->', OUT_DIR);
	} finally {
		await ase.close();
		await bb.close();
	}
}

main().catch((err) => {
	console.error('[TRI V2 FAIL]', err);
	process.exit(1);
});
