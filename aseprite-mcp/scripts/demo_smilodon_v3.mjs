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

const SRC_MODEL = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-assets', 'mammal', 'smilodon.bbmodel');
const ORIG_PNG = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-decompiled', 'assets', 'fossil', 'textures', 'entity', 'smilodon', 'smilodon_male.png');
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

	const pad = 16, header = 34, panelW = Math.max(lt.width, rt.width), uvH = 340;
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
	console.log('=== V3 Crisp 3D-POV Studio Smilodon (3-Ramp Economy + Shade-Aware Rosettes) ===');
	const outBb = path.join(OUT_DIR, 'smilodon_v3.bbmodel');
	const outAse = path.join(OUT_DIR, 'smilodon_v3.aseprite');
	const outPng = path.join(OUT_DIR, 'smilodon_v3.png');
	const origTurn = path.join(OUT_DIR, '05_smilodon_orig_turnaround.png');
	fs.copyFileSync(SRC_MODEL, outBb);

	const ase = await connect(ASE_SERVER, 'smi-v3-ase');
	const bb = await connect(BB_SERVER, 'smi-v3-bb');

	try {
		const sync = parseJson(await ase.callTool({
			name: 'ase_sync_bbmodel',
			arguments: { bbmodel_path: outBb, aseprite_path: outAse, clear_existing: true },
		}));
		const docId = sync.doc.doc_id;
		const bpRaw = await ase.callTool({
			name: 'ase_render_ortho',
			arguments: { doc_id: docId, mode: 'blueprint', views: ['side_right', 'front', 'back', 'top'] },
		});
		const bpMeta = JSON.parse(bpRaw.content[0].text);
		const sideMeta = bpMeta.views_meta.find((v) => v.view === 'side_right');
		const boxOf = (name) => sideMeta.cube_boxes.find((b) => b.cube === name);
		console.log(`[1] Synced Smilodon ${sync.texture_size.join('x')}, side_right ortho=${sideMeta.ortho_size.join('x')}`);

		// ── STAGE 0/2: Curated Crisp 3-Ramp Savanna Gold Palette (32 colors total!) ──
		const GOLD  = ['#946d44', '#a17c4c', '#b28d58', '#c1a16b', '#d0b681']; // luminous golden coat
		const CREAM = ['#d9c694', '#e5d4a6', '#f0e1b7', '#f9eecd'];            // sunlit cream belly/bib/paws
		const MARK  = ['#4f3a24', '#5c442b', '#6b5134', '#7b5e3e'];            // shade-aware espresso markings
		const FANG  = ['#c0b59c', '#e3dac6', '#f6f0e1'];
		const NOSE  = ['#1e1a1c', '#3c3436', '#9a5054', '#ba8276'];
		const EYE   = ['#f0c146', '#141114', '#fff6e0'];
		const COAT_ALL = [...GOLD, ...CREAM.slice(0, 3)];
		const MASTER_PALETTE = [...GOLD, ...CREAM, ...MARK, ...FANG, ...NOSE, ...EYE];

		parseJson(await ase.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				anchors: {
					coat: [GOLD[0], GOLD[2], GOLD[4], CREAM[2]],
					mark: [MARK[0], MARK[2], MARK[3]],
					cream: [CREAM[0], CREAM[3]],
					fang: [FANG[0], FANG[2]],
				},
				steps: 4,
				extra_colors: MASTER_PALETTE,
			},
		}));

		// ── STAGE 2: Continuous 3D Chain Base Coats (ZERO chest<->basin or limb cliffs!) ──
		const bodyChain = ['cube:basin', 'cube:chest', 'cube:neck', 'cube:head1', 'cube:tail'];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: bodyChain,
				colors: COAT_ALL,
				split: 0.72,
				softness: 0.36,
				scale: 1.0,
				seed: 13,
				fill_empty: true,
			},
		}));
		const foreChain = ['cube:upperarm*', 'cube:lowerarm*', 'cube:hand*'];
		const hindChain = ['cube:upperleg*', 'cube:lowerleg*', 'cube:foot*'];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: foreChain,
				colors: [...GOLD.slice(1), ...CREAM.slice(0, 3)],
				split: 0.56,
				softness: 0.44,
				scale: 1.0,
				seed: 21,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: hindChain,
				colors: [...GOLD.slice(1), ...CREAM.slice(0, 3)],
				split: 0.56,
				softness: 0.44,
				scale: 1.0,
				seed: 29,
				fill_empty: true,
			},
		}));
		// Cheek ruffs, muzzle, paws, ears, saber fangs, nose, jaw
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: ['cube:poofs*'],
				colors: [...GOLD, ...CREAM.slice(0, 2)],
				split: 0.58,
				softness: 0.46,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_fur_weave',
				region: ['cube:head2', 'cube:foot*', 'cube:hand*'],
				colors: CREAM,
				axis: 'y',
				scale: 1.0,
				seed: 33,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_fur_weave',
				region: ['face:neck:down', 'face:chest:down', 'face:basin:down'],
				colors: [CREAM[0], CREAM[1]],
				axis: 'z',
				scale: 0.8,
				seed: 37,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_fur_weave',
				region: ['face:chest:north'],
				colors: [GOLD[1], GOLD[2], GOLD[3]],
				axis: 'y',
				scale: 0.9,
				seed: 39,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_scale_weave',
				region: ['cube:ear*'],
				colors: [MARK[0], MARK[1], MARK[2]],
				scale: 1.0,
				seed: 41,
				fill_empty: true,
			},
		}));
		// Adult saber fangs ONLY (`teethR/L` — leave juvenile `teenteeth*` & `Babytooth*` transparent!)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'longitudinal_gradient',
				region: ['cube:teeth*'],
				colors: FANG,
				axis: 'y',
				reverse: true,
				strength: 1.0,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: NOSE[1], region: 'cube:nose' } }));
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: CREAM[0], region: 'cube:jaw1' } }));

		// Jagged alpha-cutout dorsal fur tufts along spine & shoulders (authentic F&A silhouette!)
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
					face: fName,
					mirror_pair: false,
					rows,
					legend: { '.': 'skip', D: MARK[0], d: MARK[2], M: GOLD[0], m: GOLD[2], L: GOLD[4] },
				},
			}));
		}

		// ── STAGE 3: 3D-POV Sculpted Cream Belly/Chest Arch + Spaced Open Jaguar Rosettes! ──
		// Crisp cream inverted-U chest arch (`chest:north`) + back rump cream patch (`basin:south`)
		const frontOrthoRaw = await ase.callTool({
			name: 'ase_render_ortho',
			arguments: { doc_id: docId, region: ['cube:chest'], fit_region: true, views: ['front'], mode: 'blueprint' },
		});
		const [frw, frh] = JSON.parse(frontOrthoRaw.content[0].text).views_meta[0].ortho_size;
		parseJson(await ase.callTool({
			name: 'ase_project_3d',
			arguments: {
				doc_id: docId,
				view: 'front',
				region: ['cube:chest'],
				fit_region: true,
				symmetric: false,
				snap_to_palette: false,
				strokes: [
					{ kind: 'arch', x0: 2, x1: frw - 3, y_base: frh, y_peak: 4, fill: true, color: CREAM[0] },
					{ kind: 'arch', x0: 3, x1: frw - 4, y_base: frh, y_peak: 6, fill: true, color: CREAM[2] },
				],
			},
		}));
		// Back rump subtle cream arch (`basin:south`)
		const backOrthoRaw = await ase.callTool({
			name: 'ase_render_ortho',
			arguments: { doc_id: docId, region: ['cube:basin'], fit_region: true, views: ['back'], mode: 'blueprint' },
		});
		const [bkw, bkh] = JSON.parse(backOrthoRaw.content[0].text).views_meta[0].ortho_size;
		parseJson(await ase.callTool({
			name: 'ase_project_3d',
			arguments: {
				doc_id: docId,
				view: 'back',
				region: ['cube:basin'],
				fit_region: true,
				symmetric: false,
				snap_to_palette: false,
				strokes: [
					{ kind: 'arch', x0: 1.8, x1: bkw - 2.8, y_base: bkh, y_peak: Math.floor(bkh * 0.56), fill: true, color: CREAM[0] },
					{ kind: 'arch', x0: 2.8, x1: bkw - 3.8, y_base: bkh, y_peak: Math.floor(bkh * 0.68), fill: true, color: CREAM[1] },
				],
			},
		}));

		// Crisp fur weave across ALL dorsal backs (`axis: 'z'`) so golden coats stay calm & tactile!
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_fur_weave',
				region: ['face:basin:up', 'face:chest:up', 'face:neck:up', 'face:tail:up'],
				colors: [GOLD[1], GOLD[2], GOLD[3]],
				axis: 'z',
				scale: 0.85,
				seed: 55,
			},
		}));

		// Crisp shade-aware open donut rosettes with GUARANTEED bright golden spacing!
		const rosetteFaces = [
			'face:basin:up', 'face:basin:east', 'face:basin:west',
			'face:chest:up', 'face:chest:east', 'face:chest:west',
			'face:neck:up', 'face:neck:east', 'face:neck:west',
			'face:upperarmR:east', 'face:upperarmL:west', 'face:upperarmR:west', 'face:upperarmL:east', 'face:upperarmR:north', 'face:upperarmL:north',
			'face:upperlegR:east', 'face:upperlegL:west', 'face:upperlegR:west', 'face:upperlegL:east', 'face:upperlegR:south', 'face:upperlegL:south',
		];
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_rosettes',
				region: rosetteFaces,
				colors: MARK,
				secondary_color: GOLD[3],
				scale: 1.0,
				seed: 71,
				shade_aware: true,
			},
		}));
		// Hand-composed crisp open donut rosettes along the exact 3D side profile (`side_right`, symmetric!)
		const ch = boxOf('chest');
		const ba = boxOf('basin');
		const ua = boxOf('upperarmR');
		const ul = boxOf('upperlegR');
		const nk = boxOf('neck');
		const sideRosettes = [];
		if (nk) {
			sideRosettes.push(
				{ kind: 'rosette', center: { x: nk.x + 2, y: nk.y + 3 }, rx: 1.4, ry: 1.4, gap_angle: 1.2, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'spot', points: [{ x: nk.x + 5, y: nk.y + 5 }], shade_ramp: 'mark', radius: 0.75 },
			);
		}
		if (ch) {
			sideRosettes.push(
				{ kind: 'rosette', center: { x: ch.x + 2, y: ch.y + 2 }, rx: 1.6, ry: 1.6, gap_angle: 0.9, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'rosette', center: { x: ch.x + 7, y: ch.y + 3 }, rx: 1.6, ry: 1.6, gap_angle: 2.3, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'rosette', center: { x: ch.x + 11, y: ch.y + 4 }, rx: 1.5, ry: 1.5, gap_angle: -0.4, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'rosette', center: { x: ch.x + 4, y: ch.y + 7 }, rx: 1.5, ry: 1.5, gap_angle: -1.1, shade_ramp: 'mark', inner_color: GOLD[4] },
				{ kind: 'rosette', center: { x: ch.x + 9, y: ch.y + 8 }, rx: 1.4, ry: 1.4, gap_angle: 1.8, shade_ramp: 'mark', inner_color: GOLD[4] },
			);
		}
		if (ba) {
			sideRosettes.push(
				{ kind: 'rosette', center: { x: ba.x + 2, y: ba.y + 2 }, rx: 1.6, ry: 1.6, gap_angle: -0.6, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'rosette', center: { x: ba.x + 7, y: ba.y + 3 }, rx: 1.7, ry: 1.7, gap_angle: 1.7, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'rosette', center: { x: ba.x + 11, y: ba.y + 5 }, rx: 1.5, ry: 1.5, gap_angle: 0.5, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'rosette', center: { x: ba.x + 4, y: ba.y + 6 }, rx: 1.5, ry: 1.5, gap_angle: 3.0, shade_ramp: 'mark', inner_color: GOLD[4] },
				{ kind: 'spot', points: [{ x: ba.x + 9, y: ba.y + 8 }], shade_ramp: 'mark', radius: 0.8 },
			);
		}
		if (ua) {
			sideRosettes.push(
				{ kind: 'rosette', center: { x: ua.x + 2, y: ua.y + 3 }, rx: 1.5, ry: 1.5, gap_angle: 0.5, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'rosette', center: { x: ua.x + 5, y: ua.y + 6 }, rx: 1.3, ry: 1.3, gap_angle: 2.2, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'spot', points: [{ x: ua.x + 2, y: ua.y + 8 }], shade_ramp: 'mark', radius: 0.8 },
			);
		}
		if (ul) {
			sideRosettes.push(
				{ kind: 'rosette', center: { x: ul.x + 2, y: ul.y + 3 }, rx: 1.5, ry: 1.5, gap_angle: 2.1, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'rosette', center: { x: ul.x + 5, y: ul.y + 6 }, rx: 1.4, ry: 1.4, gap_angle: -0.9, shade_ramp: 'mark', inner_color: GOLD[3] },
				{ kind: 'spot', points: [{ x: ul.x + 3, y: ul.y + 8 }], shade_ramp: 'mark', radius: 0.8 },
			);
		}
		parseJson(await ase.callTool({
			name: 'ase_project_3d',
			arguments: {
				doc_id: docId,
				view: 'side_right',
				region: ['cube:neck', 'cube:chest', 'cube:basin', 'cube:upperarm*', 'cube:upperleg*'],
				symmetric: true,
				depth_mode: 'all',
				snap_to_palette: false,
				strokes: sideRosettes,
			},
		}));

		// Bold crisp wavy horizontal tiger-bars across forearms & shins (`ase_project_3d` band!)
		for (const chain of [['cube:lowerarm*'], ['cube:lowerleg*']]) {
			const loRaw = await ase.callTool({
				name: 'ase_render_ortho',
				arguments: { doc_id: docId, region: chain, fit_region: true, views: ['side_right'], mode: 'blueprint' },
			});
			const [, lh] = JSON.parse(loRaw.content[0].text).views_meta[0].ortho_size;
			parseJson(await ase.callTool({
				name: 'ase_project_3d',
				arguments: {
					doc_id: docId,
					view: 'side_right',
					region: chain,
					fit_region: true,
					symmetric: true,
					depth_mode: 'all',
					snap_to_palette: false,
					strokes: [
						{ kind: 'band', y0: 1.5, y1: 2.6, wave_amp: 0.35, wave_freq: 0.8, shade_ramp: 'mark' },
						{ kind: 'band', y0: lh * 0.48, y1: lh * 0.48 + 1.1, wave_amp: 0.35, wave_freq: 0.9, phase: 1.2, shade_ramp: 'mark' },
						{ kind: 'band', y0: lh * 0.74, y1: lh * 0.74 + 1.0, wave_amp: 0.25, wave_freq: 0.7, shade_ramp: 'mark' },
					],
				},
			}));
			parseJson(await ase.callTool({
				name: 'ase_project_3d',
				arguments: {
					doc_id: docId,
					view: 'front',
					region: chain,
					fit_region: true,
					symmetric: false,
					depth_mode: 'all',
					snap_to_palette: false,
					strokes: [
						{ kind: 'band', y0: 1.5, y1: 2.6, wave_amp: 0.25, wave_freq: 0.8, shade_ramp: 'mark' },
						{ kind: 'band', y0: lh * 0.48, y1: lh * 0.48 + 1.1, wave_amp: 0.25, wave_freq: 0.8, shade_ramp: 'mark' },
						{ kind: 'band', y0: lh * 0.74, y1: lh * 0.74 + 1.0, wave_amp: 0.2, wave_freq: 0.7, shade_ramp: 'mark' },
					],
				},
			}));
		}
		// Ringed bobtail tip (`tail`)
		for (const fName of ['tail:east', 'tail:north', 'tail:south']) {
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: { doc_id: docId, face: fName, mirror_pair: true, rows: ['GG', 'mm', 'GG', 'DD', 'DD'], legend: { G: GOLD[2], m: MARK[2], D: MARK[0] } },
			}));
		}
		// Crisp sweeping cheek ruff stripes (`poofsR:north`) matching F&A feline sideburns!
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'poofsR:north',
				mirror_pair: true,
				rows: ['GGmmm', 'GmmmM', 'mmGGC', 'GGmmC', 'mGGCC', 'GCCCC', 'CCCCC'],
				legend: { G: GOLD[2], m: MARK[2], M: GOLD[4], C: CREAM[1] },
			},
		}));

		// ── STAGE 5: Fierce Feline Head, Eyes, Muzzle, Ears, Mouth & Paws (CRISP PALETTE!) ──
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head1:east',
				mirror_pair: true,
				rows: [
					'mGMGGm',
					'GmGmmb',
					'mGGWPb',
					'GGmIAd',
					'mGmmGC',
					'GmGCCC',
					'CCCCCC',
				],
				legend: { G: GOLD[2], M: GOLD[0], m: MARK[1], d: MARK[0], b: '#141114', W: EYE[2], P: EYE[1], I: EYE[0], A: GOLD[0], C: CREAM[2] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head1:north',
				mirror_pair: false,
				rows: ['mGGDGGm', 'GmGDGmG', 'DGGmGGD', 'bGmGmGb', 'GGCCCGG', 'GCCCCCG', 'CCCCCCC'],
				legend: { G: GOLD[2], m: MARK[2], D: MARK[0], b: '#141114', C: CREAM[2] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head1:up',
				mirror_pair: false,
				rows: [
					'gGmmGGg',
					'GmGGmGG',
					'mGGLGGm',
					'GGmGmGG',
					'gGGmGGg',
					'GGGLGGG',
				],
				legend: { g: GOLD[1], G: GOLD[2], L: GOLD[3], m: MARK[2] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head2:up',
				mirror_pair: false,
				rows: [
					'gGLGg',
					'GmLmG',
					'GLLLG',
					'LCLCL',
					'gCCCg',
				],
				legend: { g: GOLD[1], G: GOLD[2], L: GOLD[3], m: MARK[3], C: CREAM[1] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head2:south',
				mirror_pair: false,
				rows: [
					'gGLGg',
					'GLLLG',
					'GCLCG',
					'LCLCL',
					'CCcCC',
				],
				legend: { g: GOLD[1], G: GOLD[2], L: GOLD[3], C: CREAM[1], c: CREAM[2] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head2:east',
				mirror_pair: true,
				rows: ['mmGGN', 'GmCNN', 'mCCCc', 'CCmCc', 'mmCCC'],
				legend: { G: GOLD[2], m: MARK[2], N: NOSE[1], C: CREAM[2], c: CREAM[3] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'head2:north',
				mirror_pair: false,
				rows: ['GmmmG', 'CcNcC', 'wCmCw', 'CCmCC', 'mCCmm'],
				legend: { G: GOLD[2], m: MARK[2], N: NOSE[1], C: CREAM[2], c: CREAM[3], w: MARK[0] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: { doc_id: docId, face: 'nose:north', mirror_pair: false, rows: ['nNn', 'd0d'], legend: { n: NOSE[0], N: NOSE[1], d: '#141114', '0': NOSE[2] } },
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: {
				doc_id: docId,
				face: 'jaw1:up',
				mirror_pair: false,
				rows: ['mmmm', 'mTTm', 'mTTm', 'mttm', 'dttd', 'dddd'],
				legend: { m: NOSE[2], T: NOSE[3], t: NOSE[2], d: MARK[0] },
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: { doc_id: docId, face: 'earR:north', mirror_pair: false, rows: ['DDD', 'DpD', 'mPP'], legend: { D: MARK[0], m: MARK[2], p: NOSE[3], P: CREAM[1] } },
		}));
		parseJson(await ase.callTool({
			name: 'ase_paint_grid',
			arguments: { doc_id: docId, face: 'footR:north', mirror_pair: false, rows: ['CCmCC', 'CcCcC', 'W0W0W'], legend: { C: CREAM[1], c: CREAM[2], m: GOLD[3], W: CREAM[3], '0': MARK[2] } },
		}));

		// ── STAGE 6: Crisp Stepped Crevice AO (`palette_step_ao`) + Curated Palette Quantize! ──
		parseJson(await ase.callTool({
			name: 'ase_bake_3d_shading',
			arguments: {
				doc_id: docId,
				region: { include: 'mapped', exclude: ['cube:head1', 'cube:head2', 'cube:nose', 'cube:teeth*', 'cube:teenteeth*', 'cube:Babytooth*', 'cube:mane*', 'cube:backmane*', 'cube:lowermane*'] },
				mode: 'palette_step_ao',
				crevice_only: true,
				ao_strength: 0.24,
				ao_distance: 4.5,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_quantize',
			arguments: { doc_id: docId, region: 'mapped', colors: MASTER_PALETTE, preserve_high_contrast: true },
		}));

		// ── STAGE 7: Telemetry + Ortho + Side-by-Side Comparison! ──
		await ase.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId } });
		const metrics = parseJson(await ase.callTool({ name: 'ase_verify_uv', arguments: { doc_id: docId } }));
		console.log('\n[VERIFY] V3 SMILODON TELEMETRY:');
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
			arguments: { doc_id: docId, mode: 'textured', views: ['side_right', 'front', 'back', 'top'], save_path: path.join(OUT_DIR, '05_smilodon_v3_ortho_textured.png') },
		});
		await ase.callTool({
			name: 'ase_preview',
			arguments: { doc_id: docId, size: 780, show_uv: true, save_path: path.join(OUT_DIR, '06_smilodon_v3_uv_preview.png') },
		});

		const pushed = parseJson(await ase.callTool({
			name: 'ase_push_bbmodel',
			arguments: { doc_id: docId, bbmodel_path: outBb, png_path: outPng },
		}));
		await bb.callTool({ name: 'bb_project_open', arguments: { path: SRC_MODEL } });
		await bb.callTool({ name: 'bb_viewport_turnaround', arguments: { views: 4, cell_width: 480, cell_height: 360, save_path: origTurn } });

		parseJson(await bb.callTool({ name: 'bb_project_open', arguments: { path: outBb } }));
		parseJson(await bb.callTool({ name: 'bb_texture_replace', arguments: { path: pushed.png_path } }));
		const v3Turn = path.join(OUT_DIR, '07_smilodon_v3_turnaround.png');
		await bb.callTool({ name: 'bb_viewport_turnaround', arguments: { views: 4, cell_width: 480, cell_height: 360, save_path: v3Turn } });

		const cmpPath = path.join(OUT_DIR, '08_smilodon_orig_vs_v3_compare.png');
		buildSideBySide(origTurn, v3Turn, ORIG_PNG, outPng, 'F&A ORIGINAL SMILODON', 'V3 CRISP 3D-POV SMILODON', cmpPath);
		console.log('[DONE] Saved V3 Smilodon + Side-by-Side Comparison ->', cmpPath);
	} finally {
		await ase.close();
		await bb.close();
	}
}

main().catch((err) => {
	console.error('[SMILODON V3 FAIL]', err);
	process.exit(1);
});
