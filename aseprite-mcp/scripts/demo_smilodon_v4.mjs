import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { parseBbmodel } from '../server/bbmodel_uv.mjs';
import { drawText, fillRect, makePng, strokeRect } from '../server/region_render.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '../..');
const ASE_SERVER = path.resolve(__dirname, '../server/index.mjs');
const BB_SERVER = path.resolve(WORKSPACE_ROOT, 'blockbench-mcp/server/index.mjs');

const SRC_MODEL = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-assets', 'mammal', 'smilodon.bbmodel');
const ORIG_PNG = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-decompiled', 'assets', 'fossil', 'textures', 'entity', 'smilodon', 'smilodon_male.png');
const OUT_DIR = path.resolve(__dirname, '../demo/v4');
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

function buildSideBySideTurnaround(leftTurnPath, rightTurnPath, leftUvPath, rightUvPath, titleLeft, titleRight, outPath) {
	const lt = PNG.sync.read(fs.readFileSync(leftTurnPath));
	const rt = PNG.sync.read(fs.readFileSync(rightTurnPath));
	const lu = PNG.sync.read(fs.readFileSync(leftUvPath));
	const ru = PNG.sync.read(fs.readFileSync(rightUvPath));
	const pad = 16, header = 34, panelW = Math.max(lt.width, rt.width), uvH = 340;
	const out = makePng(panelW * 2 + pad * 3, header + lt.height + pad + uvH + pad, [16, 19, 25, 255]);
	fillRect(out, 0, 0, out.width, header, 18, 22, 30, 255);
	drawText(out, titleLeft, pad + 8, 10, [240, 210, 130, 255], 2);
	drawText(out, titleRight, pad * 2 + panelW + 8, 10, [130, 225, 165, 255], 2);
	blitScaled(out, lt, pad, header, panelW, lt.height);
	blitScaled(out, rt, pad * 2 + panelW, header, panelW, rt.height);
	const uy = header + lt.height + pad;
	fillRect(out, pad, uy, panelW, uvH, 32, 35, 42, 255);
	fillRect(out, pad * 2 + panelW, uy, panelW, uvH, 32, 35, 42, 255);
	blitScaled(out, lu, pad + 6, uy + 6, panelW - 12, uvH - 12);
	blitScaled(out, ru, pad * 2 + panelW + 6, uy + 6, panelW - 12, uvH - 12);
	strokeRect(out, pad, uy, panelW, uvH, 240, 210, 130, 140, 2);
	strokeRect(out, pad * 2 + panelW, uy, panelW, uvH, 130, 225, 165, 140, 2);
	fs.writeFileSync(outPath, PNG.sync.write(out));
}

function buildCloseupCompare(leftPath, rightPath, titleLeft, titleRight, outPath) {
	const l = PNG.sync.read(fs.readFileSync(leftPath));
	const r = PNG.sync.read(fs.readFileSync(rightPath));
	const pad = 16, header = 34;
	const out = makePng(l.width + r.width + pad * 3, Math.max(l.height, r.height) + header + pad * 2, [14, 16, 22, 255]);
	fillRect(out, 0, 0, out.width, header, 20, 24, 34, 255);
	drawText(out, titleLeft, pad + 8, 10, [240, 210, 130, 255], 2);
	drawText(out, titleRight, pad * 2 + l.width + 8, 10, [130, 225, 165, 255], 2);
	blitScaled(out, l, pad, header + pad, l.width, l.height);
	blitScaled(out, r, pad * 2 + l.width, header + pad, r.width, r.height);
	fs.writeFileSync(outPath, PNG.sync.write(out));
}

function buildFaceZoomCompare(bbPath, origPath, v4Path, faceIds, outPath, zoom = 14) {
	const manifest = parseBbmodel(bbPath);
	const o = PNG.sync.read(fs.readFileSync(origPath));
	const v = PNG.sync.read(fs.readFileSync(v4Path));
	const crops = faceIds.map((id) => manifest.faces.find((f) => f.id === id)).filter(Boolean).map((f) => ({ name: f.id, ...f.rect }));
	const pad = 12, labelH = 18, gap = 20, cols = 2;
	const rows = Math.ceil(crops.length / cols);
	const colW = Math.max(...crops.map((c) => c.w)) * zoom * 2 + gap + pad * 2;
	const rowHs = [];
	for (let r = 0; r < rows; r++) {
		let mh = 0;
		for (let k = 0; k < cols; k++) {
			const c = crops[r * cols + k];
			if (c) mh = Math.max(mh, c.h * zoom + labelH + pad);
		}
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
					const edge = (zx === 0 || zy === 0) ? 0.90 : 1.0;
					out.data[dof] = Math.round(src.data[so] * edge);
					out.data[dof + 1] = Math.round(src.data[so + 1] * edge);
					out.data[dof + 2] = Math.round(src.data[so + 2] * edge);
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
			drawText(out, `${c.name} ${c.w}X${c.h} [ORIG | V4]`, cx, cy, [235, 215, 140, 255], 1);
			blitZ(o, c.x, c.y, c.w, c.h, cx, cy + labelH);
			blitZ(v, c.x, c.y, c.w, c.h, cx + c.w * zoom + gap, cy + labelH);
		}
		cy += rowHs[r];
	}
	fs.writeFileSync(outPath, PNG.sync.write(out));
}

async function main() {
	console.log('=== V4 Hand-Crafted 3D-Spatial Smilodon (1x Crisp 3-Ramp + Binocular Eyes) ===');
	const outBb = path.join(OUT_DIR, 'smilodon_v4.bbmodel');
	const outAse = path.join(OUT_DIR, 'smilodon_v4.aseprite');
	const outPng = path.join(OUT_DIR, 'smilodon_v4.png');
	const origTurn = path.join(OUT_DIR, '08_smi_orig_turnaround.png');
	const v4Turn = path.join(OUT_DIR, '08_smi_v4_turnaround.png');
	const origClose = path.join(OUT_DIR, '09_smi_orig_closeup.png');
	const v4Close = path.join(OUT_DIR, '09_smi_v4_closeup.png');
	fs.copyFileSync(SRC_MODEL, outBb);

	const ase = await connect(ASE_SERVER, 'smi-v4-ase');
	const bb = await connect(BB_SERVER, 'smi-v4-bb');

	try {
		const sync = parseJson(await ase.callTool({
			name: 'ase_sync_bbmodel',
			arguments: { bbmodel_path: outBb, aseprite_path: outAse, clear_existing: true },
		}));
		const docId = sync.doc.doc_id;
		console.log(`[1] Synced Smilodon ${sync.texture_size.join('x')}`);

		// ── STAGE 2: Curated 1x Crisp 3-Ramp Economy + Accurate Anatomy Accents (30 colors!) ──
		const G = ['#8c663d', '#9d7648', '#b08a56', '#c2a06a', '#d3b781']; // savanna gold
		const C = ['#d9c592', '#e5d4a5', '#efe1b8', '#f7ecd0'];            // sunlit cream
		const M = ['#46321e', '#563e26', '#6a4f32', '#7f6241'];            // shade-aware espresso
		const F = ['#9e7f76', '#c9bfb0', '#e3dbcc', '#f4efe4'];            // gumline + directional ivory
		const N = ['#242122', '#383435', '#504b4a'];                       // charcoal nose leather
		const T = ['#8d333b', '#b5454e', '#cc5e65', '#f2ece2'];            // wet mouth + lower teeth
		const E = ['#f8f5ec', '#131012', '#dca435', '#b57f22'];            // binocular eye
		const MASTER = [...G, ...C, ...M, ...F, ...N, ...T, ...E];

		parseJson(await ase.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				anchors: {
					gold: [G[0], G[2], G[4]],
					cream: [C[0], C[3]],
					mark: [M[0], M[2], M[3]],
					fang: [F[0], F[3]],
				},
				steps: 4,
				extra_colors: MASTER,
			},
		}));

		// ── STAGE 3: Clean Smooth Foundation Coats (ZERO Voronoi Blobs!) ──
		const bodyChain = ['cube:basin', 'cube:chest', 'cube:neck', 'cube:head1', 'cube:tail'];
		const foreChain = ['cube:upperarm*', 'cube:lowerarm*', 'cube:hand*'];
		const hindChain = ['cube:upperleg*', 'cube:lowerleg*', 'cube:foot*'];

		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: bodyChain,
				colors: [...G, ...C.slice(0, 3)],
				split: 0.72,
				softness: 0.42,
				scale: 1.0,
				seed: 13,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: [...foreChain, ...hindChain],
				colors: [...G.slice(1), ...C.slice(0, 3)],
				split: 0.62,
				softness: 0.45,
				scale: 1.0,
				seed: 21,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: G[2], region: 'cube:poofs*' } }));
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: C[1], region: ['cube:head2', 'cube:foot*', 'cube:hand*'] } }));
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: N[1], region: 'cube:nose' } }));
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: M[1], region: 'cube:ear*' } }));
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: C[1], region: 'cube:jaw1' } }));
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: F[2], region: 'cube:teeth*' } })); // leave juvenile teenteeth*/Babytooth* transparent!
		// Calm bright belly undersides (compensating Minecraft 0.5x bottom shading!)
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: C[2], region: ['face:basin:down', 'face:chest:down', 'face:neck:down', 'face:foot*:down', 'face:hand*:down'] } }));

		// ── STAGE 4: 100% Hand-Crafted Pixel Art via `ase_paint_net` (`strict_size: true`!) ──
		const LEG = {
			'0': G[0], '1': G[1], '2': G[2], '3': G[3], '4': G[4],
			c: C[0], C: C[1], b: C[2], B: C[3],
			D: M[0], d: M[1], m: M[2], e: M[3],
			g: F[0], v: F[1], V: F[2], F: F[3],
			n: N[0], N: N[1], K: N[2],
			t: T[0], T: T[1], p: T[2], w: T[3],
			W: E[0], P: E[1], I: E[2], A: E[3],
		};

		// 4A. Hero Head, Binocular Corner-Wrapping Eyes, Charcoal Nose, Wet Red Mouth + Teeth, Pink-Gumline Fangs, Horizontal Cheek Ruffs
		parseJson(await ase.callTool({
			name: 'ase_paint_net',
			arguments: {
				doc_id: docId,
				strict_size: true,
				legend: LEG,
				faces: [
					// head1:north (7x7) — white glint W at (0,1)/(6,1), black pupil P at (0,2)/(6,2) wrapping front corner!
					{
						face: 'head1:north',
						mirror_pair: false,
						rows: [
							'd21D12d',
							'W12D21W',
							'P21d12P',
							'2122212',
							'12C2C21',
							'CbTTTbC',
							'CbTTtbC',
						],
					},
					// head1:east (6x7, mirror_pair:true, lx=5 FRONT touching head1:north left!)
					{
						face: 'head1:east',
						mirror_pair: true,
						rows: [
							'121d2d',
							'21d1IP',
							'd212AP',
							'212121',
							'12d22C',
							'2bbCbC',
							'12Cbbb',
						],
					},
					// head1:up (7x6, bottom ly=5 <-> head1:north top!) — calm golden-brown feline crown stripes!
					{
						face: 'head1:up',
						mirror_pair: false,
						rows: [
							'2211122',
							'21m2m12',
							'22m2m22',
							'112m211',
							'12m2m21',
							'm21m12m',
						],
					},
					// head2:north (5x5) — soft warm dark charcoal-brown bridge + cream whisker pads!
					{
						face: 'head2:north',
						mirror_pair: false,
						rows: [
							'1KNK1',
							'bNNNb',
							'cNNNc',
							'CbKbC',
							'CbbbC',
						],
					},
					// head2:east (5x5, mirror_pair:true, lx=4 FRONT)
					{
						face: 'head2:east',
						mirror_pair: true,
						rows: [
							'12NNK',
							'212Nb',
							'22Cbb',
							'CbbBb',
							'2cbbb',
						],
					},
					// head2:up (5x5)
					{
						face: 'head2:up',
						mirror_pair: false,
						rows: [
							'12221',
							'21K12',
							'1KNK1',
							'1KNK1',
							'1KNK1',
						],
					},
					// nose:north (3x2) — smooth charcoal leather (ZERO pink dot!)
					{
						face: 'nose:north',
						mirror_pair: false,
						rows: ['NKN', 'nNn'],
					},
					{ face: 'nose:up', mirror_pair: false, rows: ['NKN'] },
					{ face: 'nose:east', mirror_pair: true, rows: ['N', 'n'] },
					// jaw1:up (4x6, ly=5 FRONT tip touching jaw1:north top!) — wet fleshy-red tongue + white lower teeth!
					{
						face: 'jaw1:up',
						mirror_pair: false,
						rows: [
							'tttt',
							'tTTt',
							'tTpt',
							'wTpw',
							'tTTt',
							'wttw',
						],
					},
					{ face: 'jaw1:north', mirror_pair: false, rows: ['bwwb', 'cbBc', 'cCCc'] },
					// earR:north (3x3, SHARED with earL:north) — dark rim over bright cream inner ear!
					{
						face: 'earR:north',
						mirror_pair: false,
						rows: ['DdD', 'CBB', 'CBB'],
					},
					// teethR:east (2x7) & teethR:north (1x7) — pink gumline -> front-lit / back-shaded directional ivory!
					{
						face: 'teethR:east',
						mirror_pair: true,
						rows: ['gg', 'gg', 'vF', 'vF', 'VF', 'VF', 'vV'],
					},
					{
						face: 'teethR:north',
						mirror_pair: false,
						rows: ['g', 'g', 'F', 'F', 'F', 'F', 'V'],
					},
					// poofsR:north (5x7, mirror_pair:true) — CLEAN 2px horizontal tiger bars (ZERO diagonal mush!)
					{
						face: 'poofsR:north',
						mirror_pair: true,
						rows: [
							'22222',
							'ddddd',
							'22332',
							'22222',
							'mmmmm',
							'CCbbC',
							'bBBBb',
						],
					},
					{
						face: 'poofsR:west',
						mirror_pair: true,
						rows: ['222', 'ddd', '232', '222', 'mmm', 'CbC', 'bBb'],
					},
				],
			},
		}));

		// 4B. Single-Pass Hand-Spaced Rosettes, Broad Symmetrical Chest Bib, Aligned Limb Bars & Whisper-Soft Paws!
		parseJson(await ase.callTool({
			name: 'ase_paint_net',
			arguments: {
				doc_id: docId,
				strict_size: true,
				legend: LEG,
				faces: [
					// chest:east (12x11, mirror_pair:true) — organic 2x2 spots & rounded C-ring rosettes with golden corridors!
					{
						face: 'chest:east',
						mirror_pair: true,
						rows: [
							'1122dd1122d1',
							'1d2d3d222dd2',
							'1dd2dd222222',
							'2222221dd2dd',
							'2dd2112d3d2d',
							'2d3d2222dd22',
							'22dd2mm2222m',
							'12222m3m22mm',
							'2mm2c2mmC22c',
							'cCmcCbCCbmCb',
							'bBbCbbBbbCbb',
						],
					},
					// basin:east (11x10, mirror_pair:true) — organic asymmetric rosettes matching chest:east!
					{
						face: 'basin:east',
						mirror_pair: true,
						rows: [
							'1dd22112dd1',
							'1d3d2222d3d',
							'2dd22dd22dd',
							'22222d3d222',
							'2dd222dd2mm',
							'2d3d22222m3',
							'22mm2mm22mm',
							'2c22Cm3m22c',
							'cCmbCCmmCbC',
							'bBbbCbbBbbb',
						],
					},
					// neck:east (9x8, mirror_pair:true)
					{
						face: 'neck:east',
						mirror_pair: true,
						rows: [
							'1dd221dd2',
							'1d3d22d3d',
							'22dd222dd',
							'22222mm22',
							'2mm22mm22',
							'2222c22c2',
							'cCcCbmCbC',
							'bBbbCbbbb',
						],
					},
					// chest:north (11x11) — broad symmetrical rounded sunlit-cream lower chest + warm golden collar!
					{
						face: 'chest:north',
						mirror_pair: false,
						rows: [
							'11222dd2221',
							'21222d3d212',
							'2dd222dd2dd',
							'1dd222222dd',
							'22222222222',
							'222cCCCc222',
							'22cCbbbCc22',
							'2cCbbBbbCc2',
							'cCbBBBBBbCc',
							'cbBBBBBBBbc',
							'cbbBBBBBBbc',
						],
					},
					// basin:south (9x10) — rounded warm cream inner rump patch framed by spotted gold flanks!
					{
						face: 'basin:south',
						mirror_pair: false,
						rows: [
							'2dd222dd2',
							'2dd222222',
							'2222dd2d2',
							'222ccc222',
							'22cCbbCc2',
							'2cCbbbBC2',
							'2CbBBBBb2',
							'cCbBBBBbc',
							'cCbbBBbCc',
							'ccbbbbbcc',
						],
					},
					// Asymmetric organic spotted dorsal backs (warm espresso `m`/`e` keeps rest_zone_delta < 20!)
					{
						face: 'chest:up',
						mirror_pair: false,
						rows: [
							'22222122mm2',
							'2mm22122mm2',
							'2mm22122222',
							'2222212mm22',
							'222mm122222',
							'222mm122mm2',
							'2mm22122m3m',
							'222221222mm',
							'22222122222',
							'22mm212mm22',
							'22mm2122222',
							'22222122222',
						],
					},
					{
						face: 'basin:up',
						mirror_pair: false,
						rows: [
							'222212mm2',
							'2mm212mm2',
							'222212222',
							'22mm12222',
							'2222122mm',
							'2mm212222',
							'222212mm2',
							'22mm12m3m',
							'222212222',
							'2mm212222',
							'2222122mm',
						],
					},
					{
						face: 'neck:up',
						mirror_pair: false,
						rows: [
							'221122',
							'2mm122',
							'2211mm',
							'221122',
							'2mm122',
							'221122',
							'221mm2',
							'221122',
							'221122',
						],
					},
					// Upper limbs — organic rounded 2x2 spots & C-rings flowing down into golden knees!
					{
						face: 'upperarmR:east',
						mirror_pair: true,
						rows: [
							'22dd22',
							'2d3d22',
							'22dd22',
							'222222',
							'222dd2',
							'222dd2',
							'2mm222',
							'2mm222',
							'222mm2',
							'222222',
							'2c222c',
							'cCcbCb',
							'bBbbBb',
						],
					},
					{
						face: 'upperlegR:east',
						mirror_pair: true,
						rows: [
							'22dd222',
							'2d3d222',
							'22dd222',
							'2222dd2',
							'2222dd2',
							'2mm2222',
							'2mm2222',
							'2222mm2',
							'2222mm2',
							'2c222c2',
							'cCcbCbC',
							'bBbbBbb',
						],
					},
					// Lower forelimbs — 3D-aligned 2px cohesive horizontal tiger bars around ALL 4 sides!
					{ face: 'lowerarmR:east',  mirror_pair: true, rows: ['22222', 'ddddd', 'ddddd', '22322', '22222', 'mmmmm', 'mmmmm', 'CCbbC', 'bBBBb', 'bBBBb'] },
					{ face: 'lowerarmR:north', mirror_pair: true, rows: ['2222',  'dddd',  'dddd',  '2322',  '2222',  'mmmm',  'mmmm',  'CbbC',  'BBBB',  'bBBb'] },
					{ face: 'lowerarmR:south', mirror_pair: true, rows: ['2222',  'dddd',  'dddd',  '2232',  '2222',  'mmmm',  'mmmm',  'CbbC',  'BBBB',  'bBBb'] },
					{ face: 'lowerarmR:west',  mirror_pair: true, rows: ['22222', 'ddddd', 'ddddd', '23222', '22222', 'mmmmm', 'mmmmm', 'CCbbC', 'bBBBb', 'bBBBb'] },
					// Lower hindlimbs — 3D-aligned 2px cohesive horizontal tiger bars around ALL 4 sides!
					{ face: 'lowerlegR:east',  mirror_pair: true, rows: ['22222', 'ddddd', 'ddddd', '22322', '22222', 'mmmmm', 'mmmmm', 'CCbbC', 'bBBBb', 'bBBBb'] },
					{ face: 'lowerlegR:north', mirror_pair: true, rows: ['222',   'ddd',   'ddd',   '232',   '222',   'mmm',   'mmm',   'CbC',   'BBB',   'bBb'] },
					{ face: 'lowerlegR:south', mirror_pair: true, rows: ['222',   'ddd',   'ddd',   '232',   '222',   'mmm',   'mmm',   'CbC',   'BBB',   'bBb'] },
					{ face: 'lowerlegR:west',  mirror_pair: true, rows: ['22222', 'ddddd', 'ddddd', '23222', '22222', 'mmmmm', 'mmmmm', 'CCbbC', 'bBBBb', 'bBBBb'] },
					// Whisper-soft sunlit cream paws (footR:north SHARED across all 4 paws! ZERO dark fork slots!)
					{
						face: 'footR:north',
						mirror_pair: false,
						rows: ['CbbbC', 'bBBBb', 'BcBcB'],
					},
					{
						face: 'footR:east',
						mirror_pair: false,
						rows: ['CbbbC', 'bBBBb', 'bBcBb'],
					},
					// Ringed bobtail ending in dark espresso tip
					{ face: 'tail:east',  mirror_pair: true, rows: ['22', 'mm', '22', 'dd', 'DD'] },
					{ face: 'tail:north', mirror_pair: true, rows: ['22', 'mm', '22', 'dd', 'DD'] },
					{ face: 'tail:south', mirror_pair: true, rows: ['22', 'mm', '22', 'dd', 'DD'] },
				],
			},
		}));

		// Jagged alpha-cutout dorsal fur tufts along spine & shoulders
		for (const fName of ['maneR:east', 'maneL:west', 'lowermaneR:east', 'lowermaneL:west', 'backmaneR:east', 'backmaneL:west']) {
			const h = fName.startsWith('lowermane') ? 4 : 2;
			const w = fName.startsWith('backmane') ? 12 : 8;
			const rows = [];
			for (let y = 0; y < h; y++) {
				let row = '';
				for (let x = 0; x < w; x++) {
					if (y === 0) row += ((x % 3 === 1) ? 'D' : (x % 2 === 0 ? '0' : '.'));
					else if (y === h - 1) row += (x % 2 === 0 ? '2' : '3');
					else row += ((x % 3 === 2) ? 'd' : '1');
				}
				rows.push(row);
			}
			parseJson(await ase.callTool({
				name: 'ase_paint_grid',
				arguments: { doc_id: docId, face: fName, mirror_pair: false, rows, legend: { '.': 'skip', ...LEG } },
			}));
		}

		// ── STAGE 5: Gentle Stepped Crevice AO + Master-Palette Lock! ──
		parseJson(await ase.callTool({
			name: 'ase_bake_3d_shading',
			arguments: {
				doc_id: docId,
				region: {
					include: 'mapped',
					exclude: ['cube:head1', 'cube:head2', 'cube:nose', 'cube:jaw1', 'cube:ear*', 'cube:teeth*', 'cube:teenteeth*', 'cube:Babytooth*', 'cube:foot*', 'cube:hand*', 'cube:mane*', 'cube:backmane*', 'cube:lowermane*'],
				},
				mode: 'palette_step_ao',
				crevice_only: true,
				ao_strength: 0.18,
				ao_distance: 4.0,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_quantize',
			arguments: { doc_id: docId, region: 'mapped', colors: MASTER, preserve_high_contrast: true },
		}));

		// ── STAGE 6: Verify Telemetry (style_mode: crisp_1x!) + Post-Paint 3D Net ──
		await ase.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId } });
		const metrics = parseJson(await ase.callTool({
			name: 'ase_verify_uv',
			arguments: { doc_id: docId, style_mode: 'crisp_1x' },
		}));
		console.log('\n[VERIFY] V4 SMILODON TELEMETRY:');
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
			avg_saturation: metrics.avg_saturation,
			avg_value: metrics.avg_value,
			rest_zone_delta: metrics.rest_zone_delta,
			avg_run_x: metrics.avg_run_x,
			flank_run_x: metrics.flank_run_x,
			seam_3d_audit: metrics.seam_3d_audit,
			art_warnings: metrics.art_warnings,
		}, null, 2));

		await ase.callTool({
			name: 'ase_inspect_3d_net',
			arguments: {
				doc_id: docId,
				cubes: ['head1', 'head2', 'nose', 'jaw1', 'poofsR', 'earR'],
				zoom: 12,
				show_occlusion: true,
				save_path: path.join(OUT_DIR, '06_smi_v4_net_after.png'),
			},
		});

		const pushed = parseJson(await ase.callTool({
			name: 'ase_push_bbmodel',
			arguments: { doc_id: docId, bbmodel_path: outBb, png_path: outPng },
		}));

		// Render F&A Original + V4 Turnarounds & 6-View Tight Anatomical Close-Ups!
		await bb.callTool({ name: 'bb_project_open', arguments: { path: SRC_MODEL } });
		await bb.callTool({ name: 'bb_viewport_turnaround', arguments: { views: 4, cell_width: 480, cell_height: 360, save_path: origTurn } });
		await bb.callTool({ name: 'bb_viewport_closeup_sheet', arguments: { cell_width: 420, cell_height: 340, save_path: origClose } });

		parseJson(await bb.callTool({ name: 'bb_project_open', arguments: { path: outBb } }));
		parseJson(await bb.callTool({ name: 'bb_texture_replace', arguments: { path: pushed.png_path } }));
		await bb.callTool({ name: 'bb_viewport_turnaround', arguments: { views: 4, cell_width: 480, cell_height: 360, save_path: v4Turn } });
		await bb.callTool({ name: 'bb_viewport_closeup_sheet', arguments: { cell_width: 420, cell_height: 340, save_path: v4Close } });

		buildFaceZoomCompare(
			SRC_MODEL,
			ORIG_PNG,
			outPng,
			[
				'head1:east', 'head1:north', 'head2:east', 'head2:north',
				'nose:north', 'poofsR:north', 'earR:north', 'teethR:east',
				'chest:east', 'chest:north', 'basin:east', 'basin:up',
				'upperarmR:east', 'lowerarmR:east', 'footR:north', 'jaw1:up',
			],
			path.join(OUT_DIR, '07_smi_v4_faces_12x.png'),
			14
		);
		buildSideBySideTurnaround(origTurn, v4Turn, ORIG_PNG, outPng, 'F&A ORIGINAL SMILODON', 'V4 HAND-CRAFTED SMILODON', path.join(OUT_DIR, '08_smi_v4_turnaround_compare.png'));
		buildCloseupCompare(origClose, v4Close, 'F&A ORIGINAL CLOSE-UPS', 'V4 HAND-CRAFTED CLOSE-UPS', path.join(OUT_DIR, '09_smi_v4_closeup_compare.png'));

		console.log('[DONE] V4 Smilodon proofs saved under', OUT_DIR);
	} finally {
		await ase.close();
		await bb.close();
	}
}

main().catch((err) => {
	console.error('[SMILODON V4 FAIL]', err);
	process.exit(1);
});
