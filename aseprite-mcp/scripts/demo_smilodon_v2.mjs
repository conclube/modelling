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
	'mammal',
	'smilodon.bbmodel'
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
	console.log('=== V2 Cross-Archetype Proof: Painterly Smilodon (Fur + Rosettes + Feline Anatomy) ===');
	const outBb = path.join(OUT_DIR, 'smilodon_v2.bbmodel');
	const outAse = path.join(OUT_DIR, 'smilodon_v2.aseprite');
	const outPng = path.join(OUT_DIR, 'smilodon_v2.png');
	fs.copyFileSync(SRC_MODEL, outBb);

	const ase = await connect(ASE_SERVER, 'smi-v2-ase');
	const bb = await connect(BB_SERVER, 'smi-v2-bb');

	try {
		const sync = parseJson(await ase.callTool({
			name: 'ase_sync_bbmodel',
			arguments: { bbmodel_path: outBb, aseprite_path: outAse, clear_existing: true },
		}));
		const docId = sync.doc.doc_id;
		console.log(`[1] Synced Smilodon ${sync.texture_size[0]}x${sync.texture_size[1]}px, ${sync.faces} faces, oob=${sync.uv_audit.out_of_bounds_faces}`);

		// ── STAGE 2: Warm Golden-Tawny Hue-Shifted OKLCH Bridge Ramps (F&A 35° warm arc!) ──
		const palRes = parseJson(await ase.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				anchors: {
					coat: ['#433224', '#a6885b', '#ebdcb6'],    // muted savanna ochre -> warm sunlit cream
					rosette: ['#281b13', '#523825', '#be8a4c'], // deep espresso ring -> warm amber interior
					fang: ['#b3a892', '#e0d6c2', '#f7f2e4'],    // ivory saber fangs
					nose: ['#201c1e', '#4c3e3f', '#a65458'],    // dark charcoal nose -> dusty rose mouth
				},
				steps: 14,
				harmonize_tint: '#564c40',
				harmonize_amount: 0.14,
				extra_colors: ['#f0c146', '#141114', '#fff6e0', '#8f3f46'],
			},
		}));
		const COAT = palRes.ramps.coat.colors;
		const ROSETTE = palRes.ramps.rosette.colors;
		const FANG = palRes.ramps.fang.colors;
		const NOSE = palRes.ramps.nose.colors;

		// Non-destructive layer stack
		await ase.callTool({ name: 'ase_layer_manage', arguments: { doc_id: docId, action: 'update', target: 'Base', new_name: 'L1_Base_Countershade' } });
		for (const [name, blend, opacity] of [
			['L2_Tactile_Surface', 'NORMAL', 180],
			['L3_Macro_Markings', 'NORMAL', 250],
			['L5_Head_Anatomy', 'NORMAL', 255],
			['L6_Lighting_Glaze', 'NORMAL', 210],
		]) {
			await ase.callTool({ name: 'ase_layer_manage', arguments: { doc_id: docId, action: 'create', name, blend_mode: blend, opacity } });
		}

		// ── STAGE 3: L1_Base_Countershade (soft fur countershading + cream chest/belly/muzzle/paws!) ──
		const bodyCubes = ['cube:basin', 'cube:chest', 'cube:neck', 'cube:head1', 'cube:tail'];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'drip_countershade',
				region: bodyCubes,
				colors: COAT.slice(2, 14), // bright warm golden-tawny back -> sunlit cream belly!
				split: 0.62,
				softness: 0.56,
				drip_depth: 0.18,
				scale: 1.0,
				strength: 1.0,
				seed: 11,
				fill_empty: true,
			},
		}));
		// Chest front cream fur bib (`chest:north`)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'painterly_fur',
				region: ['face:chest:north', 'face:neck:down', 'face:chest:down', 'face:basin:down'],
				colors: COAT.slice(9, 14),
				axis: 'y',
				scale: 1.15,
				strength: 1.0,
				seed: 15,
				fill_empty: true,
			},
		}));
		// Limbs: upper tawny -> lower warm taupe -> cream paws
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'drip_countershade',
				region: ['cube:upperarm*', 'cube:upperleg*'],
				colors: COAT.slice(3, 13),
				split: 0.66,
				softness: 0.52,
				drip_depth: 0.15,
				scale: 1.1,
				strength: 1.0,
				seed: 23,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'drip_countershade',
				region: ['cube:lowerarm*', 'cube:lowerleg*'],
				colors: COAT.slice(4, 14),
				split: 0.52,
				softness: 0.50,
				drip_depth: 0.12,
				scale: 1.15,
				strength: 1.0,
				seed: 27,
				fill_empty: true,
			},
		}));
		// Cream paws, warm whisker muzzle (`head2`), cheek ruffs (`poofs*`), ears
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'painterly_fur',
				region: ['cube:foot*', 'cube:hand*', 'cube:head2'],
				colors: COAT.slice(9, 14),
				axis: 'y',
				scale: 1.2,
				strength: 1.0,
				seed: 31,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'drip_countershade',
				region: ['cube:poofs*'],
				colors: COAT.slice(3, 14),
				split: 0.55,
				softness: 0.48,
				drip_depth: 0.14,
				scale: 1.2,
				strength: 1.0,
				seed: 37,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'tactile_hide',
				region: ['cube:ear*'],
				colors: COAT.slice(1, 7),
				scale: 1.0,
				strength: 1.0,
				seed: 41,
				fill_empty: true,
			},
		}));
		// Jagged shaggy fur crests along spine & shoulders (alpha-cutout silhouette matching F&A!)
		for (const fName of ['maneR:east', 'maneL:west', 'lowermaneR:east', 'lowermaneL:west', 'backmaneR:east', 'backmaneL:west']) {
			const h = fName.startsWith('lowermane') ? 4 : 2;
			const w = fName.startsWith('backmane') ? 12 : 8;
			const rows = [];
			for (let y = 0; y < h; y++) {
				let row = '';
				for (let x = 0; x < w; x++) {
					if (y === 0) row += ((x % 3 === 1) ? 'D' : (x % 2 === 0 ? 'M' : '.'));
					else if (y === h - 1) row += (x % 2 === 0 ? 'm' : 'L');
					else row += ((x % 3 === 2) ? 'd' : 'M');
				}
				rows.push(row);
			}
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: {
					doc_id: docId,
					layer: 'L1_Base_Countershade',
					face: fName,
					mirror_pair: false,
					rows,
					legend: { '.': 'skip', D: COAT[1], d: COAT[2], M: COAT[4], m: COAT[6], L: COAT[9] },
				},
			}));
		}
		// Adult saber fangs (`teethR/L` only — leave juvenile `teenteeth*` and `Babytooth*` transparent!)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L1_Base_Countershade',
				pattern: 'longitudinal_gradient',
				region: ['cube:teeth*'],
				colors: FANG,
				axis: 'y',
				reverse: true,
				strength: 1.0,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, layer: 'L1_Base_Countershade', fill_region: true, color: NOSE[1], region: 'cube:nose' },
		}));
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, layer: 'L1_Base_Countershade', fill_region: true, color: COAT[9], region: 'cube:jaw1' },
		}));
		console.log('[2] L1_Base_Countershade complete');

		// ── STAGE 4: L2_Tactile_Surface (Flowing directional fur hair locks!) ──
		const furSideFaces = [
			'face:basin:east', 'face:basin:west', 'face:basin:south',
			'face:chest:east', 'face:chest:west',
			'face:neck:east', 'face:neck:west',
			'face:upperarmR:east', 'face:upperarmR:west', 'face:upperarmR:north', 'face:upperarmR:south',
			'face:upperarmL:east', 'face:upperarmL:west', 'face:upperarmL:north', 'face:upperarmL:south',
			'face:upperlegR:east', 'face:upperlegR:west', 'face:upperlegR:north', 'face:upperlegR:south',
			'face:upperlegL:east', 'face:upperlegL:west', 'face:upperlegL:north', 'face:upperlegL:south',
			'face:lowerarmR:east', 'face:lowerarmR:west', 'face:lowerarmR:north', 'face:lowerarmR:south',
			'face:lowerarmL:east', 'face:lowerarmL:west', 'face:lowerarmL:north', 'face:lowerarmL:south',
			'face:lowerlegR:east', 'face:lowerlegR:west', 'face:lowerlegR:north', 'face:lowerlegR:south',
			'face:lowerlegL:east', 'face:lowerlegL:west', 'face:lowerlegL:north', 'face:lowerlegL:south',
			'face:poofsR:east', 'face:poofsR:west', 'face:poofsR:north', 'face:poofsL:east', 'face:poofsL:west', 'face:poofsL:north',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L2_Tactile_Surface',
				pattern: 'painterly_fur',
				region: furSideFaces,
				colors: COAT.slice(2, 13),
				axis: 'y',
				scale: 1.28,
				strength: 0.42,
				seed: 55,
				as_glaze_layer: true,
			},
		}));
		// Tactile hair flow along backs & top faces (`axis: 'z'`!)
		const furTopFaces = [
			'face:basin:up', 'face:chest:up', 'face:neck:up', 'face:head1:up', 'face:head2:up', 'face:tail:up',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L2_Tactile_Surface',
				pattern: 'painterly_fur',
				region: furTopFaces,
				colors: COAT.slice(2, 8),
				axis: 'z',
				scale: 1.25,
				strength: 0.56,
				seed: 61,
				as_glaze_layer: true,
			},
		}));
		console.log('[3] L2_Tactile_Surface (flowing directional fur) complete');

		// ── STAGE 5: L3_Macro_Markings (Open Jaguar Rosettes + Bold Leg/Tail Bars!) ──
		const rosetteRegions = [
			'face:basin:up', 'face:basin:east', 'face:basin:west', 'face:basin:south',
			'face:chest:up', 'face:chest:east', 'face:chest:west',
			'face:neck:up', 'face:neck:east', 'face:neck:west',
			'face:upperarmR:east', 'face:upperarmL:west', 'face:upperarmR:west', 'face:upperarmL:east',
			'face:upperarmR:north', 'face:upperarmL:north', 'face:upperarmR:south', 'face:upperarmL:south',
			'face:upperlegR:east', 'face:upperlegL:west', 'face:upperlegR:west', 'face:upperlegL:east',
			'face:upperlegR:north', 'face:upperlegL:north', 'face:upperlegR:south', 'face:upperlegL:south',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				layer: 'L3_Macro_Markings',
				pattern: 'painterly_rosettes',
				region: rosetteRegions,
				colors: [ROSETTE[0], ROSETTE[12]],
				scale: 1.28,
				strength: 0.94,
				seed: 77,
				as_glaze_layer: true,
			},
		}));
		// Hand-composed ocelot/rosette accents across front shoulders & chest flanks!
		for (const [fName, pts] of [
			['upperarmR:east', [[2, 2], [4, 5], [2, 8], [4, 10]]],
			['upperarmR:north', [[1, 3], [3, 6], [2, 9]]],
			['chest:east', [[3, 3], [8, 4], [5, 6]]],
		]) {
			parseJson(await ase.callTool({
				name: 'ase_paint_strokes',
				arguments: {
					doc_id: docId,
					layer: 'L3_Macro_Markings',
					face: fName,
					mirror_pair: true,
					strokes: pts.map(([x, y]) => ({
						kind: 'spot', points: [{ x, y }], color: ROSETTE[0], opacity: 0.78, radius: 0.75, feather: 0.4,
					})),
				},
			}));
		}
		// Hand-composed bold lower-leg & forearm feline stripes (just like F&A Smilodon!)
		for (const fName of ['lowerarmR:east', 'lowerarmR:north', 'lowerlegR:east', 'lowerlegR:north']) {
			parseJson(await ase.callTool({
				name: 'ase_paint_strokes',
				arguments: {
					doc_id: docId,
					layer: 'L3_Macro_Markings',
					face: fName,
					mirror_pair: true,
					strokes: [
						{ kind: 'polyline', points: [{ x: 0, y: 2 }, { x: 4, y: 2.5 }], color: ROSETTE[0], opacity: 0.85, radius: 0.6, feather: 0.25 },
						{ kind: 'polyline', points: [{ x: 0, y: 5.5 }, { x: 4, y: 5 }], color: ROSETTE[0], opacity: 0.82, radius: 0.6, feather: 0.25 },
						{ kind: 'polyline', points: [{ x: 0, y: 8.2 }, { x: 4, y: 8 }], color: ROSETTE[2], opacity: 0.72, radius: 0.5, feather: 0.30 },
					],
				},
			}));
		}
		// Ringed bobtail tip (`tail`)
		for (const fName of ['tail:east', 'tail:north', 'tail:south']) {
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: {
					doc_id: docId,
					layer: 'L3_Macro_Markings',
					face: fName,
					mirror_pair: true,
					blend: 'alpha',
					rows: ['..', 'dd', '..', 'DD', 'DD'],
					legend: { '.': 'skip', d: ROSETTE[2] + 'dd', D: ROSETTE[0] + 'ee' },
				},
			}));
		}
		// Cheek ruff stripes (`poofsR:east` / `poofsR:north`, mirrored!)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L3_Macro_Markings',
				face: 'poofsR:north',
				mirror_pair: true,
				blend: 'alpha',
				rows: [
					'.ddd.',
					'dd.MM',
					'.d.dd',
					'M..MM',
					'.dd..',
					'd..MM',
					'.....',
				],
				legend: { '.': 'skip', d: ROSETTE[1] + 'cc', M: COAT[11] + '88' },
			},
		}));
		console.log('[4] L3_Macro_Markings (open rosettes + leg stripes + tail rings) complete');

		// ── STAGE 6: L5_Head_Anatomy (Fierce feline eyes, forehead stripes, muzzle, pink mouth, ears, paws!) ──
		// head1:east (6x7, mir=false, TL=3.5,21.7,-15.5 TR=3.5,21.7,-21.5 -> lx=5 is FRONT toward snout!)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'head1:east',
				mirror_pair: true,
				blend: 'alpha',
				rows: [
					'd.d..d',
					'.d.ddb',
					'd..WPb', // fierce forward feline eye with white glint & dark tear-duct liner!
					'..dIAd', // golden amber iris
					'd.dd.C',
					'.d.CCC',
					'..CCCC',
				],
				legend: {
					'.': 'skip',
					d: ROSETTE[1] + 'cc',
					b: '#1a1210ee',
					W: '#fff6e0',
					P: '#121014',
					I: '#f0c146',
					A: '#b87b22',
					C: COAT[12] + 'bb',
				},
			},
		}));
		// head1:north (7x7): classic big-cat forehead stripes + brow tufts + pale chin bridge!
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'head1:north',
				mirror_pair: false,
				blend: 'alpha',
				rows: [
					'd..D..d',
					'.d.D.d.',
					'D..d..D',
					'b.d.d.b',
					'I.CCC.I',
					'.CCCCC.',
					'.CCCCC.',
				],
				legend: {
					'.': 'skip',
					D: ROSETTE[0] + 'dd',
					d: ROSETTE[2] + 'bb',
					b: '#1a1210ee',
					I: COAT[7] + 'bb',
					C: COAT[12] + 'bb',
				},
			},
		}));
		// head2:east (5x5, mir=false, TL=2.5,21.4,-21.2 TR=2.5,21.4,-26.2 -> lx=0 back touching head1, lx=4 front!)
		// Subtle feline tear-duct / muzzle-bridge cheek stripe connecting eye cleanly into pale muzzle & nose!
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'head2:east',
				mirror_pair: true,
				blend: 'alpha',
				rows: [
					'dd..N',
					'.d.NN',
					'd.C..',
					'CC.w.',
					'ddCCC',
				],
				legend: {
					'.': 'skip',
					d: ROSETTE[1] + 'aa',
					N: NOSE[1] + 'cc',
					C: COAT[13] + 'bb',
					w: ROSETTE[0] + '77',
				},
			},
		}));
		// head2:north (5x5): pale cream whisker pads + subtle dark muzzle bridge & lip line
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'head2:north',
				mirror_pair: false,
				blend: 'alpha',
				rows: [
					'.ddd.',
					'C.N.C',
					'w.d.w',
					'CCdCC',
					'dddd.',
				],
				legend: {
					'.': 'skip',
					d: ROSETTE[2] + 'aa',
					N: NOSE[1] + 'dd',
					C: COAT[13] + 'cc',
					w: ROSETTE[0] + '88',
				},
			},
		}));
		// nose:north (3x2): dark slate feline nose + muted rose nostrils
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'nose:north',
				mirror_pair: false,
				rows: [
					'nNn',
					'd0d',
				],
				legend: { n: NOSE[0], N: NOSE[3], d: '#1a1618', '0': NOSE[6] },
			},
		}));
		// jaw1:up (4x6): painted crimson-pink inner mouth & tongue!
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'jaw1:up',
				mirror_pair: false,
				rows: [
					'mmmm',
					'mTTm',
					'mTTm',
					'mttm',
					'dttd',
					'dddd',
				],
				legend: { m: '#6e2c32', T: '#b5565d', t: '#8f3f46', d: '#361a1c' },
			},
		}));
		// earR:north (3x3, SHARED with earL:north! lx=0 outer dark rim, lx=2 inner!)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'earR:north',
				mirror_pair: false,
				rows: [
					'DDD',
					'DpD',
					'dPP',
				],
				legend: { D: ROSETTE[0], d: ROSETTE[2], p: '#b88578', P: COAT[11] },
			},
		}));
		// footR:north (5x3, SHARED across ALL 4 paws!): sculpted cream toes + crisp dark clefts!
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				layer: 'L5_Head_Anatomy',
				face: 'footR:north',
				mirror_pair: false,
				rows: [
					'CCwCC',
					'CcCcC',
					'W0W0W',
				],
				legend: { C: COAT[11], c: COAT[12], w: COAT[8], W: COAT[13], '0': ROSETTE[2] },
			},
		}));
		console.log('[5] L5_Head_Anatomy complete');

		// ── STAGE 7: L6_Lighting_Glaze (Crevice AO overlay layer, preserving fur locks!) ──
		parseJson(await ase.callTool({
			name: 'ase_bake_3d_shading',
			arguments: {
				doc_id: docId,
				region: { include: 'mapped', exclude: ['cube:head1', 'cube:head2', 'cube:nose', 'cube:teeth*', 'cube:teenteeth*', 'cube:Babytooth*', 'cube:mane*', 'cube:backmane*', 'cube:lowermane*'] },
				mode: 'overlay_layer',
				target_layer: 'L6_Lighting_Glaze',
				crevice_only: true,
				ao_strength: 0.24,
				ao_distance: 4.5,
				shadow_tint: '#2b1e22',
			},
		}));
		console.log('[6] L6_Lighting_Glaze complete');

		// ── Verify Telemetry & Render Visual Proofs ──
		await ase.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId } });
		const metrics = parseJson(await ase.callTool({ name: 'ase_verify_uv', arguments: { doc_id: docId } }));
		console.log('\n[VERIFY] V2 SMILODON TELEMETRY:');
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
			unpainted_face_count: metrics.unpainted_face_count,
			art_warnings: metrics.art_warnings,
		}, null, 2));

		await ase.callTool({
			name: 'ase_preview',
			arguments: { doc_id: docId, size: 780, show_uv: true, save_path: path.join(OUT_DIR, '05_smilodon_v2_uv_preview.png') },
		});
		await ase.callTool({
			name: 'ase_inspect_region',
			arguments: {
				doc_id: docId,
				region: ['face:head1:east', 'face:head1:west', 'face:head1:north', 'face:head2:north', 'face:nose:north', 'face:jaw1:up', 'face:earR:north', 'face:footR:north'],
				save_path: path.join(OUT_DIR, '06_smilodon_v2_focal_inspect.png'),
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
			arguments: { views: 4, cell_width: 480, cell_height: 360, save_path: path.join(OUT_DIR, '07_smilodon_v2_turnaround.png') },
		});
		console.log('[DONE] Saved all V2 Smilodon assets & renders ->', OUT_DIR);
	} finally {
		await ase.close();
		await bb.close();
	}
}

main().catch((err) => {
	console.error('[SMILODON V2 FAIL]', err);
	process.exit(1);
});
