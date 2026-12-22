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
const OUT_DIR = path.resolve(__dirname, '../demo/masterwork');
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
	console.log('=== Skill-Driven Masterwork Triceratops (voxel-texturing pipeline) ===');
	const outBb = path.join(OUT_DIR, 'triceratops_masterwork.bbmodel');
	const outAse = path.join(OUT_DIR, 'triceratops_masterwork.aseprite');
	const outPng = path.join(OUT_DIR, 'triceratops_masterwork.png');
	fs.copyFileSync(SRC_MODEL, outBb);

	const ase = await connect(ASE_SERVER, 'mw-ase');
	const bb = await connect(BB_SERVER, 'mw-bb');

	try {
		// ── STAGE 1: Sync & UV/Orientation Audit ──
		const sync = parseJson(await ase.callTool({
			name: 'ase_sync_bbmodel',
			arguments: { bbmodel_path: outBb, aseprite_path: outAse, clear_existing: true },
		}));
		const docId = sync.doc.doc_id;
		console.log(`[1] Synced: ${sync.texture_size[0]}x${sync.texture_size[1]}px, ${sync.faces} faces, oob=${sync.uv_audit.out_of_bounds_faces}`);

		// ── STAGE 2: Art-Direct & Harmonize Palette (Sage-Slate & Ochre-Frill Forest Triceratops) ──
		// Continuous 9-step naturalist hide countershading ramp (dark charcoal-moss -> sage-umber -> dusty khaki -> pale limestone-cream)
		const BODY_RAMP = [
			'#222721', // 0: deepest dorsal charcoal-moss
			'#2d342b', // 1: dorsal resting dark
			'#3b4437', // 2: upper shoulder/ridge
			'#4e5846', // 3: mid-upper sage-moss
			'#666c58', // 4: transitional olive-taupe
			'#82836f', // 5: mid-flank khaki-grey
			'#9d9b87', // 6: lower flank warm stone
			'#b8b29e', // 7: belly edge parchment
			'#cfc8b6', // 8: calm bright limestone-cream belly
		];
		const FRILL_RAMP = [
			'#281d19', // 0: deep framing umber
			'#46241b', // 1: dark burnt sienna
			'#6e2f20', // 2: muted terracotta
			'#9b3a24', // 3: primary ochre-vermilion
			'#be522e', // 4: warm focal coral-ochre
			'#dc8543', // 5: bright amber highlight
		];
		const HORN_RAMP = [
			'#332e29', // 0: dark smoky root
			'#4d463f', // 1: weathered umber-grey
			'#6e655c', // 2: muted horn taupe
			'#8d8479', // 3: aged stone-ivory
			'#aba194', // 4: pale horn mid
			'#cfc7b8', // 5: worn ivory tip
		];
		const KERATIN_RAMP = [
			'#1d1a19', // 0: deepest nostril/cleft
			'#2e2a28', // 1: dark keratin base
			'#453f3c', // 2: beak midtone
			'#615953', // 3: worn ridge
			'#847a70', // 4: pale claw/toe keratin
			'#a89e92', // 5: light toe highlight
		];
		const EYE_PAL = {
			brow: '#1c201b',
			orbit: '#5e3226',
			pupil: '#121114',
			irisDark: '#b87624',
			irisLight: '#e3b84f',
			glint: '#fff6e0',
			cream: '#c8c0ad',
		};

		// Register harmonized named ramps in Aseprite palette for preview & tooling
		await ase.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				ramps: {
					body: '#666c58',
					frill: '#9b3a24',
					horn: '#8d8479',
					keratin: '#453f3c',
					eye: '#d49a35',
				},
				steps: 6,
				harmonize_tint: '#443d34',
				harmonize_amount: 0.14,
				extra_colors: ['#222721', '#2d342b', '#b8b29e', '#cfc8b6', '#121114', '#fff6e0', '#e3b84f'],
			},
		});
		await ase.callTool({
			name: 'ase_palette_preview',
			arguments: { doc_id: docId, save_path: path.join(OUT_DIR, '01_masterwork_palette.png') },
		});
		console.log('[2] Built harmonized naturalist palette & saved 01_masterwork_palette.png');

		// ── STAGE 3: Continuous Base Coats & Biological Countershading ──
		const allBodyCubes = [
			'cube:lowerBodyBreathing',
			'cube:upperBodyBreathing',
			'cube:neck',
			'cube:head',
			'cube:tail*',
			'cube:*Arm',
			'cube:*Thigh',
			'cube:*Leg',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'organic_countershade',
				region: allBodyCubes,
				colors: BODY_RAMP,
				split: 0.48,
				softness: 0.72,
				scale: 0.95,
				strength: 1.0,
				dither: 'none',
				fill_empty: true,
				snap_to_palette: false,
			},
		}));

		// Keep dorsal back & ventral belly calm with velvety organic weave (sweet-spot rest_zone_delta ~5-12)
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: BODY_RAMP[1], region: ['face:lowerBodyBreathing:up', 'face:upperBodyBreathing:up', 'face:neck:up', 'face:tail1:up', 'face:tail2:up', 'face:tail3:up', 'face:head:up'] },
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'subtle_weave',
				region: ['face:lowerBodyBreathing:up', 'face:upperBodyBreathing:up', 'face:neck:up', 'face:tail1:up', 'face:tail2:up', 'face:tail3:up', 'face:head:up'],
				colors: [BODY_RAMP[1], BODY_RAMP[2], BODY_RAMP[0], BODY_RAMP[2]],
				scale: 0.95,
				strength: 0.85,
				snap_to_palette: false,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: BODY_RAMP[8], region: ['face:lowerBodyBreathing:down', 'face:upperBodyBreathing:down', 'face:neck:down'] },
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'subtle_weave',
				region: ['face:lowerBodyBreathing:down', 'face:upperBodyBreathing:down', 'face:neck:down'],
				colors: [BODY_RAMP[8], BODY_RAMP[7], BODY_RAMP[7], BODY_RAMP[8]],
				scale: 1.0,
				strength: 0.72,
				snap_to_palette: false,
			},
		}));
		console.log('[3] Laid smooth organic countershading + calm rest zones');

		// ── STAGE 4: Macro Anatomical Markings ──
		// Richer mid-flank dappled mottling + soft hide grain breaking up horizontal contour bands!
		const flankFaces = [
			'face:lowerBodyBreathing:east', 'face:lowerBodyBreathing:west',
			'face:upperBodyBreathing:east', 'face:upperBodyBreathing:west',
			'face:neck:east', 'face:neck:west',
			'face:tail1:east', 'face:tail1:west',
			'face:tail2:east', 'face:tail2:west',
			'face:tail3:east', 'face:tail3:west',
			'face:lowerBodyBreathing:north', 'face:lowerBodyBreathing:south',
			'face:upperBodyBreathing:north', 'face:upperBodyBreathing:south',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'dappled_flank',
				region: flankFaces,
				colors: [BODY_RAMP[1], BODY_RAMP[3], BODY_RAMP[6]],
				split: 0.45,
				scale: 1.25,
				strength: 0.85,
				seed: 23,
				snap_to_palette: false,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'subtle_weave',
				region: flankFaces,
				colors: [BODY_RAMP[3], BODY_RAMP[5], BODY_RAMP[2], BODY_RAMP[6]],
				scale: 1.3,
				strength: 0.48,
				seed: 41,
				snap_to_palette: false,
			},
		}));
		// Subtle vertical dorsal saddle scallops along upper flanks (echoes F&A's natural vertical flow!)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'stripes',
				region: ['face:lowerBodyBreathing:east', 'face:lowerBodyBreathing:west', 'face:upperBodyBreathing:east', 'face:upperBodyBreathing:west', 'face:tail1:east', 'face:tail1:west'],
				axis: 'z',
				stripe_color: BODY_RAMP[2],
				scale: 0.85,
				threshold: 0.42,
				strength: 0.42,
				seed: 7,
				snap_to_palette: false,
			},
		}));
		// Grounded leg tones (avoid pale "white socks" on legs!) + smooth curved hip/shoulder shading
		const legCubes = ['cube:*Thigh', 'cube:*Leg', 'cube:*UpperArm', 'cube:*LowerArm'];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'organic_countershade',
				region: legCubes,
				colors: [BODY_RAMP[1], BODY_RAMP[2], BODY_RAMP[3], BODY_RAMP[4], BODY_RAMP[5], BODY_RAMP[6]],
				split: 0.56,
				softness: 0.82,
				scale: 0.9,
				strength: 1.0,
				dither: 'none',
				fill_empty: true,
				snap_to_palette: false,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'hip_saddle',
				region: ['cube:*Thigh', 'cube:*UpperArm'],
				colors: [BODY_RAMP[3], BODY_RAMP[5], BODY_RAMP[1], BODY_RAMP[6]],
				strength: 0.52,
				snap_to_palette: false,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'subtle_weave',
				region: legCubes,
				colors: [BODY_RAMP[3], BODY_RAMP[5], BODY_RAMP[2], BODY_RAMP[6]],
				scale: 1.1,
				strength: 0.42,
				seed: 13,
				snap_to_palette: false,
			},
		}));
		// Smooth dark-root -> pale-ivory-tip keratin gradients on ALL horns (0 crosswise noise!)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'longitudinal_gradient',
				region: ['cube:leftHorn1', 'cube:leftHorn2', 'cube:rightHorn1', 'cube:rightHorn2', 'cube:noseHorn'],
				colors: HORN_RAMP,
				axis: 'auto',
				reverse: true,
				scale: 0.6,
				strength: 1.0,
				fill_empty: true,
				snap_to_palette: false,
			},
		}));
		// Grounded warm-taupe base for feet & hands, dark keratin base for beak & lower jaw
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: BODY_RAMP[4], region: ['cube:*Foot', 'cube:*Hand'] },
		}));
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: KERATIN_RAMP[2], region: ['cube:beak', 'cube:beakbottom'] },
		}));
		console.log('[4] Painted organic flank dapples, vertical scallops, grounded leg saddles, and horn gradients');

		// ── STAGE 5: Sculpt Focal Zones Pixel-by-Pixel (Verified Face Orientations!) ──
		// Calm dark weathered backing on frill rear & edges (subtle 3-tone variation)
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: BODY_RAMP[1], region: 'cube:frill*' },
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'subtle_weave',
				region: ['face:frill:south', 'face:frill:east', 'face:frill:west', 'face:frillL:south', 'face:frillL:east', 'face:frillL:west', 'face:frillR:south', 'face:frillR:east', 'face:frillR:west'],
				colors: [BODY_RAMP[1], BODY_RAMP[2], BODY_RAMP[0], BODY_RAMP[2]],
				scale: 0.95,
				strength: 0.85,
				snap_to_palette: false,
			},
		}));

		// 5b. Frill center front display (`frill:north`, 8x14, ly=0 TOP outer rim)
		const frillLegend = {
			D: BODY_RAMP[0], // deepest frame
			M: BODY_RAMP[1], // dark sage-moss base
			S: BODY_RAMP[2], // mid ridge
			O: HORN_RAMP[4], // pale osteoderm bump
			o: HORN_RAMP[2], // osteoderm base
			f: FRILL_RAMP[1], // dark sienna rim
			r: FRILL_RAMP[2], // muted terracotta
			R: FRILL_RAMP[3], // focal ochre-vermilion
			A: FRILL_RAMP[4], // warm focal coral
			G: FRILL_RAMP[5], // amber center glow
		};
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'frill:north',
				mirror_pair: false,
				rows: [
					'oOoooOoo', // scalloped top osteoderms
					'DoDDDoDD',
					'MffSSffM',
					'frRSSRrf',
					'rRAGGArr',
					'rRASSRrf',
					'frRSSRrf',
					'frRSrrrf',
					'frrSSrrf',
					'fRrSSrRf',
					'fRRSSRRf',
					'fRrSSrRf',
					'MfrSSrfM',
					'DDMSSMDD',
				],
				legend: frillLegend,
			},
		}));

		// 5c. Frill lateral front wing (`frillL:north` shared with `frillR:north`, 10x12!)
		// Remember verified orientation: lx=0 is INNER seam touching frill:north, lx=9 is OUTER rim!
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'frillL:north',
				mirror_pair: false, // shared UV with frillR:north — paint once directly!
				rows: [
					'oooOooOoOo', // scalloped outer top rim
					'DDDDDDDDDO',
					'MMfffMMMDd'.replace('d', 'o'),
					'ffrRRrfMDM',
					'rRAAARrfDo',
					'rRAGARrfDM',
					'rRAAARrfDO',
					'frRRRrffDM',
					'fMfrrffMDo',
					'MMMDMMMMDM',
					'MMMDMMMMDO',
					'DDDDDDDDDM',
				],
				legend: frillLegend,
			},
		}));
		// Frill outer edges (`frill:up`, `frillL:up`, `frillL:east`) -> pale osteoderm trim
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'frill:up',
				mirror_pair: false,
				rows: [
					'oOoooOoo',
					'DDDoDDDD',
				],
				legend: frillLegend,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'frillL:up',
				mirror_pair: false,
				rows: [
					'oooOooOoOo',
					'DDDDDDDDDO',
				],
				legend: frillLegend,
			},
		}));

		// 5d. Expressive head side (`head:east`, 6x8, mir=true, R=+Z -> lx=0 is FRONT toward beak!)
		// Mirrored cleanly to head:west via mirror_pair: true!
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head:east',
				mirror_pair: true,
				rows: [
					'BBBBBB', // dark dorsal brow ridge
					'MSSSSM', // upper temple
					'rBBBBM', // overhanging dark brow + terracotta flare
					'rWPIrM', // luminous eye: highlight + pupil + amber iris + orbital rim
					'rDIAoM', // lower eyelid + warm cheek flare
					'SSrro.', // subtle cheek fold -> taupe
					'llllll', // smooth cream lower jaw transition
					'CCCCCC', // pale throat/chin edge
				],
				legend: {
					'.': 'skip',
					B: EYE_PAL.brow,
					M: BODY_RAMP[1],
					S: BODY_RAMP[2],
					r: FRILL_RAMP[2],
					o: BODY_RAMP[4],
					W: EYE_PAL.glint,
					P: EYE_PAL.pupil,
					I: EYE_PAL.irisLight,
					A: EYE_PAL.irisDark,
					D: EYE_PAL.orbit,
					l: BODY_RAMP[7],
					C: EYE_PAL.cream,
				},
			},
		}));
		// Clean head:north (8x8) crown + subtle nasal bridge + pale chin
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head:north',
				mirror_pair: false,
				rows: [
					'BBBBBBBB',
					'BMMMMMMB',
					'MSrrSSrM'.replace(/r/g, 'S'),
					'rSrrrrSr',
					'rSBBBBrr'.replace('rr', 'Sr'),
					'SSMMMMSS',
					'llllllll',
					'CCCCCCCC',
				],
				legend: {
					B: BODY_RAMP[0],
					M: BODY_RAMP[1],
					S: BODY_RAMP[2],
					r: FRILL_RAMP[2],
					l: BODY_RAMP[6],
					C: BODY_RAMP[7],
				},
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: BODY_RAMP[1], region: 'face:head:up' },
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'subtle_weave',
				region: ['face:head:up', 'face:beak:up'],
				colors: [BODY_RAMP[1], BODY_RAMP[2], BODY_RAMP[0], BODY_RAMP[2]],
				scale: 0.95,
				strength: 0.85,
				snap_to_palette: false,
			},
		}));

		// 5e. Sculpted Beak & Nostril (`beak:east`, 10x6, R=-Z -> lx=0 is BACK touching head, lx=9 is FRONT tip!)
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'beak:east',
				mirror_pair: true,
				rows: [
					'SMMMKKKkkk', // upper snout bridge -> dark keratin tip
					'rrSMN0KKkk', // cheek flare + recessed nostril (N/0)
					'rrSM00KKkk', // nostril lower + dark keratin
					'rSSMMMMKkk', // sculpted side cheek -> beak curve
					'MSSSSMMKkk', // upper lip line
					'llllDD0000', // pale throat back -> crisp dark beak mouth edge
				],
				legend: {
					S: BODY_RAMP[2],
					M: BODY_RAMP[1],
					r: FRILL_RAMP[2],
					l: BODY_RAMP[6],
					K: KERATIN_RAMP[2],
					k: KERATIN_RAMP[1],
					N: KERATIN_RAMP[3],
					D: KERATIN_RAMP[1],
					'0': KERATIN_RAMP[0],
				},
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'beak:north',
				mirror_pair: false,
				rows: [
					'kKRRKk'.replace('RR', 'KK'),
					'kKWWKk',
					'kKWWKk',
					'kKKKKk',
					'kK00Kk',
					'000000',
				],
				legend: {
					k: KERATIN_RAMP[1],
					K: KERATIN_RAMP[2],
					W: KERATIN_RAMP[3],
					'0': KERATIN_RAMP[0],
				},
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: BODY_RAMP[1], region: 'face:beak:up' },
		}));
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: BODY_RAMP[8], region: ['face:beakbottom:down', 'face:beak:down'] },
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'beakbottom:east',
				mirror_pair: true,
				rows: [
					'0000000KKk',
					'CCCCCCCkkk',
				],
				legend: {
					'0': KERATIN_RAMP[0],
					K: KERATIN_RAMP[2],
					k: KERATIN_RAMP[1],
					C: BODY_RAMP[7],
				},
			},
		}));

		// 5f. Sculpted chunky 3-toed Triceratops feet & hands (1-gap-2-gap-1 keratin pads, grounded side wrap!)
		const toeLegend = {
			A: BODY_RAMP[3],
			S: BODY_RAMP[4],
			H: HORN_RAMP[4],
			T: HORN_RAMP[3],
			D: KERATIN_RAMP[0],
		};
		for (const fName of ['leftFoot:north', 'leftHand:north']) {
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: {
					doc_id: docId,
					face: fName,
					mirror_pair: true,
					rows: [
						'AAAAAA',
						'SSSSSS',
						'HDHH0H'.replace('0', 'D'),
						'TDTTDT',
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
					face: fName,
					mirror_pair: true,
					rows: [
						'AA',
						'SS',
						'HS',
						'TD',
					],
					legend: toeLegend,
				},
			}));
		}
		console.log('[5] Sculpted focal frill osteoderms/eyespots, expressive eyes, beak nostril, and 3-toe feet');

		// ── STAGE 6: Gentle Crevice-Only 3D AO (Preserves Countershading & Calm Rest Zones!) ──
		parseJson(await ase.callTool({
			name: 'ase_bake_3d_shading',
			arguments: {
				doc_id: docId,
				region: { include: 'mapped', exclude: ['cube:head', 'cube:beak', 'cube:frill'] },
				mode: 'ramp_step',
				crevice_only: true,
				ao_strength: 0.22,
				ao_distance: 4.5,
				dither: 'none',
			},
		}));
		console.log('[6] Baked gentle crevice-only inter-cube AO');

		// ── STAGE 7: Telemetry + 3D Turnaround Verification ──
		await ase.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId } });
		const metrics = parseJson(await ase.callTool({ name: 'ase_verify_uv', arguments: { doc_id: docId } }));
		console.log('[7] ARTISTIC TELEMETRY:', {
			coverage_pct: metrics.coverage_pct,
			oob: metrics.uv_audit.out_of_bounds_faces,
			unique_colors: metrics.unique_colors,
			avg_saturation: metrics.avg_saturation,
			avg_value: metrics.avg_value,
			avg_neighbor_delta: metrics.avg_neighbor_delta,
			rest_zone_delta: metrics.rest_zone_delta,
			art_warnings: metrics.art_warnings,
		});

		await ase.callTool({
			name: 'ase_preview',
			arguments: { doc_id: docId, size: 780, show_uv: true, save_path: path.join(OUT_DIR, '02_masterwork_uv_preview.png') },
		});
		await ase.callTool({
			name: 'ase_inspect_region',
			arguments: { doc_id: docId, region: ['face:head:east', 'face:head:west', 'face:head:north', 'face:beak:east', 'face:beak:north', 'face:frill:north', 'face:frillL:north', 'face:leftFoot:north'], save_path: path.join(OUT_DIR, '03_masterwork_focal_inspect.png') },
		});

		const pushed = parseJson(await ase.callTool({
			name: 'ase_push_bbmodel',
			arguments: { doc_id: docId, bbmodel_path: outBb, png_path: outPng },
		}));
		parseJson(await bb.callTool({ name: 'bb_project_open', arguments: { path: outBb } }));
		parseJson(await bb.callTool({ name: 'bb_texture_replace', arguments: { path: pushed.png_path } }));
		await bb.callTool({
			name: 'bb_viewport_turnaround',
			arguments: { views: 4, cell_width: 480, cell_height: 360, save_path: path.join(OUT_DIR, '04_masterwork_bb_turnaround.png') },
		});
		console.log('[8] Saved 04_masterwork_bb_turnaround.png ->', OUT_DIR);
	} finally {
		await ase.close();
		await bb.close();
	}
}

main().catch((err) => {
	console.error('[MASTERWORK FAIL]', err);
	process.exit(1);
});
