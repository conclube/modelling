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
const DEMO_DIR = path.resolve(__dirname, '../demo');
fs.mkdirSync(DEMO_DIR, { recursive: true });

function parseJson(res) {
	assert.ok(!res.isError, `MCP Error: ${res.content?.[0]?.text}`);
	return JSON.parse(res.content[0].text);
}

async function connect(serverPath, name) {
	const transport = new StdioClientTransport({
		command: 'node',
		args: [serverPath],
		stderr: 'inherit',
	});
	const client = new Client({ name, version: '1.0.0' });
	await client.connect(transport);
	return client;
}

async function main() {
	console.log('=== Triceratops Blockbench <-> Aseprite Aligned Retexturing Demo ===');
	const origCopy = path.join(DEMO_DIR, 'triceratops_original.bbmodel');
	const jappaBb = path.join(DEMO_DIR, 'triceratops_jappa.bbmodel');
	const retroBb = path.join(DEMO_DIR, 'triceratops_volcanic_16bit.bbmodel');
	fs.copyFileSync(SRC_MODEL, origCopy);
	fs.copyFileSync(SRC_MODEL, jappaBb);
	fs.copyFileSync(SRC_MODEL, retroBb);

	const ase = await connect(ASE_SERVER, 'demo-ase');
	const bb = await connect(BB_SERVER, 'demo-bb');

	try {
		// Capture original Blockbench turnaround
		parseJson(await bb.callTool({ name: 'bb_project_open', arguments: { path: origCopy } }));
		await bb.callTool({
			name: 'bb_viewport_turnaround',
			arguments: { views: 4, cell_width: 420, cell_height: 320, save_path: path.join(DEMO_DIR, '01_bb_original_turnaround.png') },
		});
		console.log('[1] Saved 01_bb_original_turnaround.png');

		// Sync clean canvas into Aseprite (preserving exact 2x HD 194x128 resolution & UVs!)
		const sync = parseJson(await ase.callTool({
			name: 'ase_sync_bbmodel',
			arguments: {
				bbmodel_path: jappaBb,
				aseprite_path: path.join(DEMO_DIR, 'triceratops_jappa.aseprite'),
				clear_existing: true,
			},
		}));
		const docId = sync.doc.doc_id;
		console.log(`[2] Synced Triceratops: ${sync.texture_size[0]}x${sync.texture_size[1]}px, ${sync.cubes} cubes, ${sync.faces} faces`);

		// Build cohesive OKLCH hue-shifted ramps (cool indigo shadows -> warm sunlight highlights)
		const rampRes = parseJson(await ase.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				ramps: {
					skin: '#4f6d45',      // mossy olive-green hide
					belly: '#c6b489',     // warm sandy underbelly
					frill: '#8e4d38',     // terracotta-russet display frill
					horn: '#dfd5ba',      // aged ivory bone/horns
					claws: '#3b3532',     // dark keratin beak/claws
					eye_iris: '#d98a2b',  // amber reptilian eye
				},
				steps: 5,
				shadow_hue_shift: 26,
				highlight_hue_shift: 18,
				contrast: 0.35,
			},
		}));
		await ase.callTool({
			name: 'ase_palette_preview',
			arguments: { doc_id: docId, save_path: path.join(DEMO_DIR, '02_ase_palette_ramps.png') },
		});
		console.log(`[3] Built ${rampRes.palette_size}-color hue-shifted palette`);

		const R = rampRes.ramps;

		// Fill mapped body base using 3D dorsal-to-ventral countershading (Bayer 4x4!)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'countershade',
				region: 'mapped',
				color: R.skin.colors[2],
				secondary_color: R.belly.colors[2],
				split: 0.42,
				softness: 0.24,
				dither: 'bayer4x4',
				strength: 1.0,
				fill_empty: true,
			},
		}));

		// Region-lock frill for terracotta display pattern + ivory edge accents
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: R.frill.colors[2], region: 'cube:frill*' },
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'rosettes',
				region: 'cube:frill*',
				colors: [R.frill.colors[2], R.eye_iris.colors[2], R.frill.colors[1], R.frill.colors[3]],
				scale: 0.9,
				strength: 0.9,
				seed: 19,
			},
		}));

		// Region-lock horns & beak/claws with exact semantic selectors
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: R.horn.colors[2], region: ['cube:*Horn*', 'cube:noseHorn'] },
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'stripes',
				region: ['cube:*Horn*', 'cube:noseHorn'],
				axis: 'z',
				stripe_color: R.horn.colors[1],
				scale: 2.2,
				threshold: 0.55,
				strength: 0.85,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_draw',
			arguments: { doc_id: docId, fill_region: true, color: R.claws.colors[2], region: ['cube:beak*', 'cube:*Foot', 'cube:*Hand'] },
		}));

		// Add organic reptilian scales & dorsal tiger-stripes on torso/tail/neck/head ONLY
		const hideRegion = {
			include: ['cube:lowerBody*', 'cube:upperBody*', 'cube:neck', 'cube:head', 'cube:tail*', 'cube:*Arm', 'cube:*Leg', 'cube:*Thigh'],
		};
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'stripes',
				region: ['cube:lowerBody*', 'cube:upperBody*', 'cube:tail*'],
				axis: 'z',
				stripe_color: R.skin.colors[1],
				scale: 0.75,
				threshold: 0.35,
				strength: 0.85,
				dither: 'bayer2x2',
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'scales',
				region: hideRegion,
				colors: [R.skin.colors[2], R.belly.colors[2], R.skin.colors[1], R.skin.colors[3]],
				scale: 1.0,
				strength: 0.55,
				seed: 7,
			},
		}));

		// Symmetric 3D-aware lighting + inter-cube crevice AO + bevel highlights (Jappa style!)
		parseJson(await ase.callTool({
			name: 'ase_style_apply',
			arguments: {
				doc_id: docId,
				style: 'minecraft_jappa',
				region: 'mapped',
				light_dir: [0.0, 0.88, -0.47], // symmetric in X for mirrored UVs!
				seed: 12,
			},
		}));

		// Zoom-inspect head:east before stamping crisp bilateral eyes & brow ridge
		const headFaces = parseJson(await ase.callTool({
			name: 'ase_region_list',
			arguments: { doc_id: docId, filter: 'cube:head' },
		}));
		const eastFace = headFaces.faces.find((f) => f.id === 'head:east');
		if (eastFace && eastFace.rect.w >= 6 && eastFace.rect.h >= 6) {
			const eyeOx = Math.max(1, Math.floor(eastFace.rect.w * 0.25));
			const eyeOy = Math.max(1, Math.floor(eastFace.rect.h * 0.3));
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: {
					doc_id: docId,
					face: 'head:east',
					offset_x: eyeOx,
					offset_y: eyeOy,
					mirror_pair: true,
					rows: [
						'.DDD.',
						'DKKWD',
						'DKAKD',
						'.DDD.',
					],
					legend: {
						'.': 'skip',
						D: R.skin.colors[0],
						K: '#14131a',
						A: R.eye_iris.colors[3],
						W: '#fff4d6',
					},
				},
			}));
			console.log(`[4] Stamped mirrored eyes on head:east (${eastFace.rect.w}x${eastFace.rect.h}) <-> ${eastFace.mirror_pair}`);
		}

		// Save Jappa .aseprite, inspect UV coverage, preview full canvas + zoomed head
		await ase.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId } });
		const uvStats = parseJson(await ase.callTool({ name: 'ase_verify_uv', arguments: { doc_id: docId } }));
		console.log('[5] Jappa UV audit:', { coverage: uvStats.coverage_pct, colors: uvStats.unique_colors, oob: uvStats.uv_audit.out_of_bounds_faces });

		await ase.callTool({
			name: 'ase_preview',
			arguments: { doc_id: docId, size: 780, show_uv: true, save_path: path.join(DEMO_DIR, '03_ase_jappa_uv_preview.png') },
		});
		await ase.callTool({
			name: 'ase_inspect_region',
			arguments: { doc_id: docId, region: 'cube:head', save_path: path.join(DEMO_DIR, '04_ase_head_inspect.png') },
		});

		// Push Jappa texture into Blockbench & live-reload via bb_texture_replace!
		const jappaPush = parseJson(await ase.callTool({
			name: 'ase_push_bbmodel',
			arguments: { doc_id: docId, bbmodel_path: jappaBb, png_path: path.join(DEMO_DIR, 'triceratops_jappa.png') },
		}));
		parseJson(await bb.callTool({ name: 'bb_texture_replace', arguments: { path: jappaPush.png_path } }));
		await bb.callTool({
			name: 'bb_viewport_turnaround',
			arguments: { views: 4, cell_width: 420, cell_height: 320, save_path: path.join(DEMO_DIR, '05_bb_jappa_turnaround.png') },
		});
		console.log('[6] Saved 05_bb_jappa_turnaround.png');

		// === Variant 2: Volcanic Retro 16-bit style via palette ramp swaps + sel-out! ===
		parseJson(await ase.callTool({
			name: 'ase_palette_swap',
			arguments: { doc_id: docId, ramp_swap: { ramp_name: 'skin', new_base_hex: '#463b47' } },
		}));
		parseJson(await ase.callTool({
			name: 'ase_palette_swap',
			arguments: { doc_id: docId, ramp_swap: { ramp_name: 'belly', new_base_hex: '#a07d65' } },
		}));
		parseJson(await ase.callTool({
			name: 'ase_palette_swap',
			arguments: { doc_id: docId, ramp_swap: { ramp_name: 'frill', new_base_hex: '#c4452b' } },
		}));
		parseJson(await ase.callTool({
			name: 'ase_style_apply',
			arguments: {
				doc_id: docId,
				style: 'retro_16bit',
				region: 'mapped',
				light_dir: [0.0, 0.88, -0.47],
				seed: 99,
			},
		}));
		await ase.callTool({
			name: 'ase_doc_save',
			arguments: { doc_id: docId, path: path.join(DEMO_DIR, 'triceratops_volcanic_16bit.aseprite') },
		});
		const retroPush = parseJson(await ase.callTool({
			name: 'ase_push_bbmodel',
			arguments: { doc_id: docId, bbmodel_path: retroBb, png_path: path.join(DEMO_DIR, 'triceratops_volcanic_16bit.png') },
		}));
		parseJson(await bb.callTool({ name: 'bb_texture_replace', arguments: { path: retroPush.png_path } }));
		await bb.callTool({
			name: 'bb_viewport_turnaround',
			arguments: { views: 4, cell_width: 420, cell_height: 320, save_path: path.join(DEMO_DIR, '06_bb_volcanic_16bit_turnaround.png') },
		});
		console.log('[7] Saved 06_bb_volcanic_16bit_turnaround.png');
		console.log('\nDEMO COMPLETE ->', DEMO_DIR);
	} finally {
		await ase.close();
		await bb.close();
	}
}

main().catch((err) => {
	console.error('[DEMO FAIL]', err);
	process.exit(1);
});
