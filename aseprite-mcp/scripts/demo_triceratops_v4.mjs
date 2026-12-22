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

const SRC_MODEL = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-assets', 'dinosaur', 'triceratops.bbmodel');
const ORIG_PNG = path.join(WORKSPACE_ROOT, 'assets', 'FossilsArcheologyRevival', 'FossilsArcheologyRevival-decompiled', 'assets', 'fossil', 'textures', 'entity', 'triceratops', 'triceratops_male.png');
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

function buildFaceZoomCompare(bbPath, origPath, v4Path, faceIds, outPath, zoom = 12) {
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
	console.log('=== V4 Hand-Crafted 3D-Spatial Triceratops (2x HD Soft-Blended Earthy Craft) ===');
	const outBb = path.join(OUT_DIR, 'triceratops_v4.bbmodel');
	const outAse = path.join(OUT_DIR, 'triceratops_v4.aseprite');
	const outPng = path.join(OUT_DIR, 'triceratops_v4.png');
	const origTurn = path.join(OUT_DIR, '03_tri_orig_turnaround.png');
	const v4Turn = path.join(OUT_DIR, '03_tri_v4_turnaround.png');
	const origClose = path.join(OUT_DIR, '04_tri_orig_closeup.png');
	const v4Close = path.join(OUT_DIR, '04_tri_v4_closeup.png');
	fs.copyFileSync(SRC_MODEL, outBb);

	const ase = await connect(ASE_SERVER, 'tri-v4-ase');
	const bb = await connect(BB_SERVER, 'tri-v4-bb');

	try {
		// ── STAGE 1: Sync & Verify 3D Net Adjacency / Occlusion ──
		const sync = parseJson(await ase.callTool({
			name: 'ase_sync_bbmodel',
			arguments: { bbmodel_path: outBb, aseprite_path: outAse, clear_existing: true },
		}));
		const docId = sync.doc.doc_id;
		console.log(`[1] Synced Triceratops ${sync.texture_size.join('x')} (scale=${sync.manifest?.scale?.join('x') || '2x2'})`);

		// ── STAGE 2: Curated 2x HD Soft-Blended Earthy Palette (33 discrete matte/hide/display tones!) ──
		const H = ['#2b231e', '#362d26', '#42372f', '#51443b', '#63554a', '#76675b', '#8b7c70', '#a09286', '#b4a79b'];
		const R = ['#472826', '#5d2b29', '#783330', '#943c38', '#ad4a44', '#bf5c52']; // desaturated rose-crimson
		const K = ['#5c504d', '#6c5f5c', '#7d706c', '#8c7e7a'];                         // matte dusty-taupe keratin
		const B = ['#1f1b19', '#292422', '#352f2c', '#433c38'];                         // matte dark slate beak
		const O = ['#4c433e', '#665c56', '#80756e'];                                    // muted bone osteoderms
		const EYE = ['#f0ece2', '#110e0f', '#9eb043', '#6d7c2c'];                       // natural olive-chartreuse eye
		const MASTER = [...H, ...R, ...K, ...B, ...O, ...EYE];

		parseJson(await ase.callTool({
			name: 'ase_palette_ramp',
			arguments: {
				doc_id: docId,
				anchors: {
					hide: [H[0], H[3], H[6], H[8]],
					rose: [R[0], R[3], R[5]],
					horn: [K[0], K[3]],
					beak: [B[0], B[3]],
				},
				steps: 5,
				extra_colors: MASTER,
			},
		}));

		// ── STAGE 3: Smooth Base Volumes + 0%-Noise Matte Keratin + Velvety Parity-Free Back ──
		const torsoChain = ['cube:lowerBodyBreathing', 'cube:upperBodyBreathing', 'cube:neck', 'cube:head', 'cube:tail1', 'cube:tail2', 'cube:tail3'];
		const hindChain = ['cube:*Thigh', 'cube:*Leg', 'cube:*Foot'];
		const foreChain = ['cube:*UpperArm', 'cube:*LowerArm', 'cube:*Hand'];

		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: torsoChain,
				colors: H.slice(1),
				split: 0.48,
				softness: 0.72,
				scale: 1.0,
				seed: 11,
				fill_empty: true,
			},
		}));
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'world_countershade',
				region: [...hindChain, ...foreChain],
				colors: H.slice(2),
				split: 0.44,
				softness: 0.72,
				scale: 1.0,
				seed: 17,
				fill_empty: true,
			},
		}));
		// Calm cylindrical velvety dorsal back (up faces: spine midline slightly darker, softening to side edges — ZERO checkerboard!)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_scale_weave',
				region: [
					'face:lowerBodyBreathing:up', 'face:upperBodyBreathing:up',
					'face:neck:up', 'face:head:up',
					'face:tail1:up', 'face:tail2:up', 'face:tail3:up',
					'face:*Thigh:up', 'face:*Leg:up', 'face:*Foot:up',
					'face:*UpperArm:up', 'face:*LowerArm:up', 'face:*Hand:up',
				],
				colors: [H[1], H[2]],
				scale: 0.65,
				seed: 29,
			},
		}));
		// Bright calm undersides (compensating Minecraft 0.5x bottom shading!)
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'crisp_scale_weave',
				region: [
					'face:lowerBodyBreathing:down', 'face:upperBodyBreathing:down',
					'face:neck:down', 'face:head:down',
					'face:tail1:down', 'face:tail2:down', 'face:tail3:down',
					'face:*Thigh:down', 'face:*Leg:down', 'face:*Foot:down',
					'face:*UpperArm:down', 'face:*LowerArm:down', 'face:*Hand:down',
					'face:beakbottom:down',
				],
				colors: [H[7], H[8]],
				scale: 0.6,
				seed: 37,
			},
		}));
		// Smooth 0%-NOISE matte dusty-taupe keratin horns!
		parseJson(await ase.callTool({
			name: 'ase_pattern',
			arguments: {
				doc_id: docId,
				pattern: 'longitudinal_gradient',
				region: ['cube:leftHorn1', 'cube:leftHorn2', 'cube:rightHorn1', 'cube:rightHorn2', 'cube:noseHorn'],
				colors: K,
				axis: 'auto',
				reverse: false,
				noise: 0,
				strength: 1.0,
				fill_empty: true,
			},
		}));
		// Clean base coats for beak & frill back faces
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: B[1], region: ['cube:beak', 'cube:beakbottom'] } }));
		parseJson(await ase.callTool({ name: 'ase_draw', arguments: { doc_id: docId, fill_region: true, color: H[1], region: 'cube:frill*' } }));

		// ── STAGE 4: 100% Hand-Crafted Pixel Art via `ase_paint_net` (`strict_size: true`!) ──
		const LEG = {
			'0': H[0], '1': H[1], '2': H[2], '3': H[3], '4': H[4], '5': H[5], '6': H[6], '7': H[7], '8': H[8],
			r: R[0], R: R[1], a: R[2], A: R[3], s: R[4], S: R[5],
			o: O[0], O: O[1], Q: O[2],
			b: B[0], k: B[1], K: B[2], m: B[3],
			W: EYE[0], P: EYE[1], I: EYE[2], D: EYE[3],
		};

		// 4A. Hero Head, Sculpted 3x2 HD Eye, Matte Slate Beak, Desaturated Rose-Crimson Butterfly Frill
		parseJson(await ase.callTool({
			name: 'ase_paint_net',
			arguments: {
				doc_id: docId,
				strict_size: true,
				legend: LEG,
				faces: [
					// head:east (6x8, mirror_pair:true, lx=0 FRONT touching head:north right & beak!)
					{
						face: 'head:east',
						mirror_pair: true,
						rows: [
							'112211',
							'rRRr21',
							'RWPIr2',
							'RPPDr2',
							'raAR23',
							'344334',
							'566655',
							'778766',
						],
					},
					// head:north (8x8, 68.8% occluded behind beak — clean dark brow + soft taupe chin, NO phantom red square!)
					{
						face: 'head:north',
						mirror_pair: false,
						rows: [
							'11222211',
							'r112211r',
							'R122221R',
							'R122221R',
							'r223322r',
							'44555544',
							'66777766',
							'78888887',
						],
					},
					// beak:east (10x6, mirror_pair:true, lx=0 BACK touching head, lx=9 FRONT tip!)
					{
						face: 'beak:east',
						mirror_pair: true,
						rows: [
							'rrRaAr0KKK',
							'RAabbarKKK',
							'aAsRarKKkk',
							'rR23kbbkbb',
							'5666bkkkkb',
							'7776bbbbbb',
						],
					},
					// beak:north (6x6, clean matte dark slate — NO goofy grey square!)
					{
						face: 'beak:north',
						mirror_pair: false,
						rows: [
							'kKKKKk',
							'kKKKKk',
							'kkKKkk',
							'kkkkkk',
							'bkkkkb',
							'bbbbbb',
						],
					},
					// beak:up (6x10, ly=0 back touching head, ly=9 front tip touching beak:north top)
					{
						face: 'beak:up',
						mirror_pair: false,
						rows: [
							'112211',
							'122221',
							'k2222k',
							'kkkkkk',
							'kKKKKk',
							'kKKKKk',
							'kKKKKk',
							'kkKKkk',
							'kkkkkk',
							'kKKKKk',
						],
					},
					// beakbottom:east (10x2, mirror_pair:true)
					{
						face: 'beakbottom:east',
						mirror_pair: true,
						rows: [
							'bbbbkkKKkk',
							'7888766655',
						],
					},
					// beakbottom:north (4x2)
					{
						face: 'beakbottom:north',
						mirror_pair: false,
						rows: [
							'kkKK',
							'6776',
						],
					},
					// frill:north (8x14, muted alternating bone spine ridges + soft-AA desaturated rose-crimson flanks!)
					{
						face: 'frill:north',
						mirror_pair: false,
						rows: [
							'2oOQQOo2',
							'112oo211',
							'1r2OO2r1',
							'ra1oo1ar',
							'RA2OO2AR',
							'As1oo1sA',
							'As2OO2sA',
							'RA1oo1AR',
							'ra2OO2ar',
							'1r1oo1r1',
							'112OO211',
							'111oo111',
							'12122121',
							'01111110',
						],
					},
					// frillL:north (10x12, SHARED with frillR:north — lx=0 OUTER rim, lx=9 INNER seam!)
					{
						face: 'frillL:north',
						mirror_pair: false,
						rows: [
							'QooQoQooQo',
							'O112111211',
							'Q12rRRrrr2',
							'o1raAAsAAa',
							'Q1RAssSsbA',
							'o1RAssbbSA',
							'Q1raAAsAAr',
							'o12rRRaRRr',
							'Q112rrRRr1',
							'o1122rRr21',
							'Q121112111',
							'o111111111',
						],
					},
					// frill:up (8x2) & frillL:up (10x2) & frillL:west (2x12) — muted bone rim osteoderms
					{ face: 'frill:up', mirror_pair: false, rows: ['2oOQQOo2', '112oo211'] },
					{ face: 'frillL:up', mirror_pair: false, rows: ['QooQoQooQo', 'O112111211'] },
					{
						face: 'frillL:west',
						mirror_pair: false,
						rows: ['Qo', 'O1', 'Q1', 'o1', 'Q1', 'o1', 'Q1', 'o1', 'Q1', 'o1', 'Q1', 'o1'],
					},
				],
			},
		}));

		// 4B. Hand-Crafted Smooth 9-Step Flanks, Haloed Dapple Ovals, Thigh Saddle & Tail Flow!
		// Every touching column matches neighbor rows seamlessly for low same_material_mean_delta!
		parseJson(await ase.callTool({
			name: 'ase_paint_net',
			arguments: {
				doc_id: docId,
				strict_size: true,
				legend: LEG,
				faces: [
					// lowerBodyBreathing:east (16x16, mirror_pair:true) — left=TAIL side, right=UPPERBODY side
					{
						face: 'lowerBodyBreathing:east',
						mirror_pair: true,
						rows: [
							'1111111111111111',
							'1121112211121111',
							'1222122221222112',
							'2222222222222222',
							'2232222322223222',
							'2333223332233322',
							'3333333233333333',
							'3344332133344333',
							'3444432244444434',
							'4421444444421444',
							'4432455444432444',
							'5555522555555555',
							'5655543556632556',
							'6666656666655666',
							'6676667766776676',
							'7777777777777777',
						],
					},
					// upperBodyBreathing:east (12x14, mirror_pair:true) — matches lowerBodyBreathing left edge & neck right edge!
					{
						face: 'upperBodyBreathing:east',
						mirror_pair: true,
						rows: [
							'111111111111',
							'112211121111',
							'222221222212',
							'223222222222',
							'233322333223',
							'333333333333',
							'334433433333',
							'344443214444',
							'442144324444',
							'443255554421',
							'555555225543',
							'666566556656',
							'677677776677',
							'777777777777',
						],
					},
					// neck:east (14x10, mirror_pair:true) — smooth bridge into head!
					{
						face: 'neck:east',
						mirror_pair: true,
						rows: [
							'11111111111111',
							'12211222112111',
							'22222222222222',
							'23332233322332',
							'33443344433343',
							'44421444444444',
							'44543554215555',
							'56665666546656',
							'67776777767767',
							'77777777777777',
						],
					},
					// tail1:east (10x10, mirror_pair:true) — smooth continuation of lowerBodyBreathing left edge!
					{
						face: 'tail1:east',
						mirror_pair: true,
						rows: [
							'1111111111',
							'1121121111',
							'1222222121',
							'2223222222',
							'2333323332',
							'3344333433',
							'3441044444',
							'4555555445',
							'5666566666',
							'6777777767',
						],
					},
					// tail2:east (12x6, mirror_pair:true)
					{
						face: 'tail2:east',
						mirror_pair: true,
						rows: [
							'111111111111',
							'122212221221',
							'233323332332',
							'344104441044',
							'556665566656',
							'677776777767',
						],
					},
					// tail3:east (12x4, mirror_pair:true)
					{
						face: 'tail3:east',
						mirror_pair: true,
						rows: [
							'111211211121',
							'223322332232',
							'344434410444',
							'566666776667',
						],
					},
					// leftThigh:east (10x12, mirror_pair:true) — muscular haunch saddle + soft haloed oval spots!
					{
						face: 'leftThigh:east',
						mirror_pair: true,
						rows: [
							'2211111122',
							'2112222112',
							'3222332223',
							'3343333433',
							'3443214443',
							'4444324444',
							'4552255544',
							'5554352255',
							'5666554365',
							'6632666666',
							'6776677676',
							'7777777777',
						],
					},
					// leftLeg:east (10x4, mirror_pair:true) — continues smoothly from leftThigh bottom row!
					{
						face: 'leftLeg:east',
						mirror_pair: true,
						rows: [
							'6665666666',
							'6776677666',
							'7777677777',
							'7787788778',
						],
					},
					// leftUpperArm:east (4x6, mirror_pair:true)
					{
						face: 'leftUpperArm:east',
						mirror_pair: true,
						rows: [
							'2112',
							'2222',
							'3333',
							'4104',
							'5555',
							'6666',
						],
					},
					// leftLowerArm:east (8x4, mirror_pair:true)
					{
						face: 'leftLowerArm:east',
						mirror_pair: true,
						rows: [
							'55555555',
							'66106666',
							'67766776',
							'77877877',
						],
					},
					// Whisper-subtle 3-toe dinosaur feet/hands (ΔL ~ 3-5%, ZERO dark holes!)
					{
						face: 'leftFoot:north',
						mirror_pair: true,
						rows: [
							'677776',
							'777777',
							'757757',
							'757757',
						],
					},
					{
						face: 'leftFoot:east',
						mirror_pair: true,
						rows: ['67', '77', '75', '75'],
					},
					{
						face: 'leftFoot:south',
						mirror_pair: true,
						rows: [
							'677776',
							'777777',
							'767767',
							'777777',
						],
					},
					{
						face: 'leftHand:north',
						mirror_pair: true,
						rows: [
							'677776',
							'777777',
							'757757',
							'757757',
						],
					},
					{
						face: 'leftHand:east',
						mirror_pair: true,
						rows: ['67', '77', '75', '75'],
					},
					{
						face: 'leftHand:south',
						mirror_pair: true,
						rows: [
							'677776',
							'777777',
							'767767',
							'777777',
						],
					},
				],
			},
		}));

		// ── STAGE 5: Gentle Stepped Crevice AO (Selective Only — Preserve Hand-Crafted Heroes!) ──
		parseJson(await ase.callTool({
			name: 'ase_bake_3d_shading',
			arguments: {
				doc_id: docId,
				region: {
					include: 'mapped',
					exclude: ['cube:head', 'cube:beak', 'cube:beakbottom', 'cube:frill*', 'cube:*Horn*', 'cube:*Foot', 'cube:*Hand'],
				},
				mode: 'palette_step_ao',
				crevice_only: true,
				ao_strength: 0.16,
				ao_distance: 4.0,
			},
		}));

		// ── STAGE 6: Verify Telemetry (style_mode: hd_painterly_2x!) + Render Post-Paint 3D Net ──
		await ase.callTool({ name: 'ase_doc_save', arguments: { doc_id: docId } });
		const metrics = parseJson(await ase.callTool({
			name: 'ase_verify_uv',
			arguments: { doc_id: docId, style_mode: 'hd_painterly_2x' },
		}));
		console.log('\n[VERIFY] V4 TRICERATOPS TELEMETRY:');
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
				cubes: ['head', 'beak', 'frill', 'frillL'],
				zoom: 12,
				show_occlusion: true,
				save_path: path.join(OUT_DIR, '01_tri_v4_net_after.png'),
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

		// Post-paint read-only comparison sheets against original F&A PNG
		buildFaceZoomCompare(
			SRC_MODEL,
			ORIG_PNG,
			outPng,
			[
				'head:east', 'head:north', 'beak:east', 'beak:north',
				'frill:north', 'frillL:north', 'leftHorn1:east', 'leftHorn2:east',
				'lowerBodyBreathing:east', 'lowerBodyBreathing:up', 'leftThigh:east', 'leftFoot:north',
			],
			path.join(OUT_DIR, '02_tri_v4_faces_12x.png'),
			12
		);
		buildSideBySideTurnaround(origTurn, v4Turn, ORIG_PNG, outPng, 'F&A ORIGINAL TRICERATOPS', 'V4 HAND-CRAFTED TRICERATOPS', path.join(OUT_DIR, '03_tri_v4_turnaround_compare.png'));
		buildCloseupCompare(origClose, v4Close, 'F&A ORIGINAL CLOSE-UPS', 'V4 HAND-CRAFTED CLOSE-UPS', path.join(OUT_DIR, '04_tri_v4_closeup_compare.png'));

		console.log('[DONE] V4 Triceratops proofs saved under', OUT_DIR);
	} finally {
		await ase.close();
		await bb.close();
	}
}

main().catch((err) => {
	console.error('[TRI V4 FAIL]', err);
	process.exit(1);
});
