import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { PNG } from 'pngjs';
import { AsepriteClient, resolveAsepriteBinary } from './aseprite_process.mjs';
import { applyTextureToBbmodelFile, extractTextureFromBbmodel, parseBbmodel, resolveRegion } from './bbmodel_uv.mjs';
import {
	STYLE_PROFILES,
	buildPaletteFromRamps,
	generateBridgeRamp,
	generateHueShiftedRamp,
	hexToRgb,
	listBuiltinPalettes,
	parseGpl,
	resolvePalettePath,
	rgbToHex,
} from './palette_engine.mjs';
import { renderCanvasPreview, renderPalettePreview, renderRegionInspect } from './region_render.mjs';
import { audit3DSeams, projectOnto3D, renderOrthoSheet } from './projection_3d.mjs';
import { computeCubeAdjacencyAndOcclusion, render3DNetSheet } from './net_3d.mjs';
import { applyManualAA, applySelectiveOutline, bake3DShading, generatePatternOverlay, quantizeToPalette } from './shading_3d.mjs';

const client = new AsepriteClient();
const docMeta = new Map(); // doc_id -> { manifest, ramps, lockedSpec, lockedRegion, bbmodelPath }
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ase-mcp-node-'));
let tmpSeq = 1;

function nextTmp(ext = '.png') {
	return path.join(tmpDir, `tmp_${tmpSeq++}${ext}`);
}

function getMeta(docId) {
	const id = String(docId || 'active');
	if (docMeta.has(id)) return docMeta.get(id);
	if (docId) return null;
	// Return last active doc if any
	const keys = [...docMeta.keys()];
	return keys.length ? docMeta.get(keys[keys.length - 1]) : null;
}

function jsonText(data) {
	return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

function imageAndJson(data, pngBuffer) {
	const content = [{ type: 'text', text: JSON.stringify(data, null, 2) }];
	if (pngBuffer) {
		content.push({
			type: 'image',
			data: pngBuffer.toString('base64'),
			mimeType: 'image/png',
		});
	}
	return { content };
}

function safeTool(fn) {
	return async (args) => {
		try {
			return await fn(args || {});
		} catch (err) {
			return {
				isError: true,
				content: [{ type: 'text', text: `Error: ${err?.message || String(err)}` }],
			};
		}
	};
}

async function resolveDocId(docId) {
	if (docId) return String(docId);
	const docs = await client.rpc('doc.list');
	const active = docs.find((d) => d.active) || docs[0];
	if (!active) throw new Error('No open Aseprite document. Call ase_doc_create, ase_doc_open, or ase_sync_bbmodel first.');
	return String(active.doc_id);
}

async function exportCurrentPng(docId, hideGuide = true) {
	const p = nextTmp('.png');
	await client.rpc('doc.export_png', { doc_id: docId, path: p, hide_guide: hideGuide });
	const buf = fs.readFileSync(p);
	try { fs.unlinkSync(p); } catch {}
	return buf;
}

async function importPngBuffer(docId, buf, layer, rects, frame = 1) {
	const p = nextTmp('.png');
	fs.writeFileSync(p, buf);
	try {
		return await client.rpc('doc.import_png', { doc_id: docId, path: p, layer, rects, frame });
	} finally {
		try { fs.unlinkSync(p); } catch {}
	}
}

function getEffectiveRegion(docId, regionSpec) {
	const meta = docMeta.get(String(docId));
	const manifest = meta?.manifest;
	if (!manifest) {
		if (regionSpec && typeof regionSpec === 'string' && regionSpec.startsWith('rect:')) {
			const parts = regionSpec.slice(5).split(',').map((n) => Math.round(Number(n)));
			if (parts.length === 4) {
				return { rects: [{ x: parts[0], y: parts[1], w: parts[2], h: parts[3] }], faces: [], pixel_count: parts[2] * parts[3] };
			}
		}
		if (meta?.lockedRegion) return meta.lockedRegion;
		return { rects: null, faces: [], pixel_count: null };
	}
	if (regionSpec !== undefined && regionSpec !== null) {
		return resolveRegion(regionSpec, manifest);
	}
	if (meta?.lockedRegion) return meta.lockedRegion;
	return { rects: null, faces: manifest.faces, pixel_count: null };
}

function getRegionOrAllFaces(docId, regionSpec) {
	const meta = docMeta.get(String(docId));
	const manifest = meta?.manifest;
	if (!manifest) throw new Error('No .bbmodel UV manifest synced for this document. Call ase_sync_bbmodel first.');
	if (regionSpec !== undefined && regionSpec !== null) {
		return resolveRegion(regionSpec, manifest);
	}
	if (meta?.lockedRegion) return meta.lockedRegion;
	return resolveRegion('mapped', manifest);
}

const server = new McpServer({
	name: 'aseprite-mcp',
	version: '1.0.0',
});

// ========================
// Project & Blockbench Sync
// ========================
server.tool('ase_doc_list', 'List all open Aseprite documents and active binary info', {}, safeTool(async () => {
	const docs = await client.rpc('doc.list');
	return jsonText({ binary: resolveAsepriteBinary(), docs });
}));

server.tool(
	'ase_doc_create',
	'Create a new Aseprite sprite (.aseprite) in RGB, Indexed, or Grayscale mode',
	{
		width: z.number().int().min(1).default(64),
		height: z.number().int().min(1).default(64),
		color_mode: z.enum(['RGB', 'INDEXED', 'GRAYSCALE']).optional().default('RGB'),
		layer_name: z.string().optional().default('Base'),
		fill_color: z.string().optional(),
		path: z.string().optional(),
	},
	safeTool(async (args) => {
		const doc = await client.rpc('doc.create', args);
		docMeta.set(String(doc.doc_id), { manifest: null, ramps: {}, lockedSpec: null, lockedRegion: null, bbmodelPath: null });
		return jsonText(doc);
	})
);

server.tool(
	'ase_doc_open',
	'Open an existing .aseprite or .png file in Aseprite',
	{ path: z.string() },
	safeTool(async (args) => {
		const doc = await client.rpc('doc.open', args);
		if (!docMeta.has(String(doc.doc_id))) {
			docMeta.set(String(doc.doc_id), { manifest: null, ramps: {}, lockedSpec: null, lockedRegion: null, bbmodelPath: null });
		}
		return jsonText(doc);
	})
);

server.tool(
	'ase_doc_save',
	'Save active Aseprite document as .aseprite (preserves layers/slices/palette) or flattened .png (auto-hides [UV_Guide])',
	{
		doc_id: z.string().optional(),
		path: z.string().optional(),
		hide_guide: z.boolean().optional().default(true),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		return jsonText(await client.rpc('doc.save', { doc_id: docId, path: args.path, hide_guide: args.hide_guide }));
	})
);

server.tool(
	'ase_sync_bbmodel',
	'Import a Blockbench Bedrock .bbmodel into Aseprite with UV slices, [UV_Guide] layer, 3D face orientation metadata, and bilateral mirror pairs',
	{
		bbmodel_path: z.string(),
		aseprite_path: z.string().optional(),
		texture_target: z.string().optional(),
		scale: z.number().optional().default(1),
		clear_existing: z.boolean().optional().default(false),
		show_guide: z.boolean().optional().default(false),
	},
	safeTool(async (args) => {
		const rawBb = JSON.parse(fs.readFileSync(args.bbmodel_path, 'utf8'));
		const tex = extractTextureFromBbmodel(rawBb, args.texture_target);
		const scaleFactor = Math.max(1, Number(args.scale) || 1);
		const baseW = (tex?.width || rawBb.resolution?.width || 64);
		const baseH = (tex?.height || rawBb.resolution?.height || 64);
		const targetW = Math.round(baseW * scaleFactor);
		const targetH = Math.round(baseH * scaleFactor);

		const manifest = parseBbmodel(args.bbmodel_path, {
			texture_target: args.texture_target,
			texture_width: targetW,
			texture_height: targetH,
		});

		const asePath = args.aseprite_path || args.bbmodel_path.replace(/\.bbmodel$/i, '.aseprite');
		const doc = await client.rpc('doc.create', {
			width: targetW,
			height: targetH,
			color_mode: 'RGB',
			layer_name: 'Base',
			path: asePath,
		});
		const docId = String(doc.doc_id);

		// Import embedded texture if present and not clearing
		if (!args.clear_existing && tex?.base64) {
			let pngBuf = Buffer.from(tex.base64, 'base64');
			if (scaleFactor !== 1) {
				const src = PNG.sync.read(pngBuf);
				const dst = new PNG({ width: targetW, height: targetH });
				for (let y = 0; y < targetH; y++) {
					const sy = Math.min(src.height - 1, Math.floor(y / scaleFactor));
					for (let x = 0; x < targetW; x++) {
						const sx = Math.min(src.width - 1, Math.floor(x / scaleFactor));
						const so = (sy * src.width + sx) * 4;
						const doff = (y * targetW + x) * 4;
						dst.data[doff] = src.data[so];
						dst.data[doff + 1] = src.data[so + 1];
						dst.data[doff + 2] = src.data[so + 2];
						dst.data[doff + 3] = src.data[so + 3];
					}
				}
				pngBuf = PNG.sync.write(dst);
			}
			await importPngBuffer(docId, pngBuf, 'Base', null, 1);
		}

		const updatedDoc = await client.rpc('uv.setup', {
			doc_id: docId,
			faces: manifest.faces.map((f) => ({ id: f.id, bone: f.bone, cube: f.cube, face: f.face, rect: f.rect })),
			show_guide: args.show_guide,
		});
		await client.rpc('doc.save', { doc_id: docId, path: asePath });

		docMeta.set(docId, {
			manifest,
			ramps: {},
			lockedSpec: null,
			lockedRegion: null,
			bbmodelPath: args.bbmodel_path,
		});

		return jsonText({
			doc: updatedDoc,
			bbmodel_path: args.bbmodel_path,
			aseprite_path: asePath,
			texture_size: [targetW, targetH],
			uv_size: [manifest.uv_width, manifest.uv_height],
			bones: manifest.bones.length,
			cubes: manifest.cubes.length,
			faces: manifest.faces.length,
			uv_audit: manifest.uv_audit,
		});
	})
);

server.tool(
	'ase_push_bbmodel',
	'Export flattened PNG (hiding [UV_Guide]) and embed it directly into a Blockbench .bbmodel file (returns png_path for bb_texture_replace live reload)',
	{
		doc_id: z.string().optional(),
		bbmodel_path: z.string().optional(),
		out_bbmodel_path: z.string().optional(),
		png_path: z.string().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const bbPath = args.bbmodel_path || meta?.bbmodelPath;
		if (!bbPath) throw new Error('bbmodel_path is required (none synced with this doc)');
		const outBb = args.out_bbmodel_path || bbPath;
		const outPng = args.png_path || outBb.replace(/\.bbmodel$/i, '.png');
		fs.mkdirSync(path.dirname(outPng), { recursive: true });
		await client.rpc('doc.export_png', { doc_id: docId, path: outPng, hide_guide: true });
		const pngBuf = fs.readFileSync(outPng);
		const embedded = applyTextureToBbmodelFile(bbPath, pngBuf, outBb);
		return jsonText({
			doc_id: docId,
			png_path: outPng,
			bbmodel_path: embedded.saved,
			bytes: embedded.bytes,
			hint: 'Call bb_texture_replace with png_path to live-reload inside an open Blockbench MCP project.',
		});
	})
);

// ========================
// UV Region Lock & Inspection
// ========================
server.tool(
	'ase_region_list',
	'List synced Blockbench bones, cubes, UV face rectangles, world normals, up-axis compass, and mirror pairs',
	{
		doc_id: z.string().optional(),
		filter: z.string().optional(),
		limit: z.number().int().optional().default(120),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		if (!meta?.manifest) throw new Error('No .bbmodel synced for this document');
		let faces = meta.manifest.faces;
		if (args.filter) {
			faces = resolveRegion(args.filter, meta.manifest).faces;
		}
		return jsonText({
			model_name: meta.manifest.model_name,
			uv_size: [meta.manifest.uv_width, meta.manifest.uv_height],
			texture_size: [meta.manifest.texture_width, meta.manifest.texture_height],
			bones: meta.manifest.bones.map((b) => ({ name: b.name, parent: b.parent, rotation: b.rotation })),
			total_matching_faces: faces.length,
			faces: faces.slice(0, args.limit).map((f) => ({
				id: f.id,
				bone: f.bone,
				cube: f.cube,
				face: f.face,
				rect: f.rect,
				mirrored: f.mirrored,
				up_axis: f.up_axis,
				world_normal: f.world_normal_label,
				mirror_pair: f.mirror_pair,
			})),
		});
	})
);

server.tool(
	'ase_region_lock',
	'Lock all subsequent edits strictly to a semantic UV region (e.g. "bone:head*", "cube:upperJaw", "face:head:east", "facing:up", or {include, exclude, expand}); pass clear=true to unlock',
	{
		doc_id: z.string().optional(),
		region: z.any().optional(),
		clear: z.boolean().optional().default(false),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		if (args.clear) {
			if (meta) { meta.lockedSpec = null; meta.lockedRegion = null; }
			const res = await client.rpc('region.lock', { doc_id: docId, clear: true });
			return jsonText(res);
		}
		const reg = getRegionOrAllFaces(docId, args.region);
		if (meta) { meta.lockedSpec = args.region; meta.lockedRegion = reg; }
		await client.rpc('region.lock', { doc_id: docId, rects: reg.rects, spec: JSON.stringify(args.region) });
		return jsonText({
			locked: true,
			region: args.region,
			matched_faces: reg.faces.length,
			rect_count: reg.rects.length,
			pixel_count: reg.pixel_count,
			face_ids: reg.faces.slice(0, 40).map((f) => f.id),
		});
	})
);

server.tool(
	'ase_inspect_region',
	'Render a zoomed pixel-grid contact sheet of specific bone/cube/face UV regions with local (0..w-1, 0..h-1) rulers, UP-axis compass, and mirror metadata',
	{
		doc_id: z.string().optional(),
		region: z.any(),
		cell_width: z.number().int().optional().default(300),
		cell_height: z.number().int().optional().default(260),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const reg = getRegionOrAllFaces(docId, args.region);
		const srcBuf = await exportCurrentPng(docId, true);
		const outPng = renderRegionInspect(srcBuf, reg.faces, {
			title: `REGION: ${typeof args.region === 'string' ? args.region : 'SELECTION'}`,
			cell_width: args.cell_width,
			cell_height: args.cell_height,
		});
		if (args.save_path) {
			fs.mkdirSync(path.dirname(args.save_path), { recursive: true });
			fs.writeFileSync(args.save_path, outPng);
		}
		return imageAndJson({
			matched_faces: reg.faces.length,
			shown_faces: reg.faces.slice(0, 12).map((f) => ({
				id: f.id,
				rect: f.rect,
				up_axis: f.up_axis,
				world_normal: f.world_normal_label,
				mirror_pair: f.mirror_pair,
			})),
			save_path: args.save_path || null,
		}, outPng);
	})
);

server.tool(
	'ase_preview',
	'Render a nearest-neighbor upscaled PNG preview of the full Aseprite canvas with checkerboard alpha, pixel grid, UV wireframe, and active region lock highlight',
	{
		doc_id: z.string().optional(),
		size: z.number().int().optional().default(768),
		show_grid: z.boolean().optional().default(false),
		show_uv: z.boolean().optional().default(true),
		show_lock: z.boolean().optional().default(true),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const srcBuf = await exportCurrentPng(docId, true);
		const outPng = renderCanvasPreview(srcBuf, {
			size: args.size,
			show_grid: args.show_grid,
			show_uv: args.show_uv && !!meta?.manifest,
			faces: meta?.manifest?.faces,
			locked_rects: args.show_lock ? meta?.lockedRegion?.rects : null,
			label: `${meta?.manifest?.model_name || 'SPRITE'}  LOCK:${meta?.lockedSpec ? JSON.stringify(meta.lockedSpec) : 'NONE'}`,
		});
		if (args.save_path) {
			fs.mkdirSync(path.dirname(args.save_path), { recursive: true });
			fs.writeFileSync(args.save_path, outPng);
		}
		return imageAndJson({ doc_id: docId, save_path: args.save_path || null }, outPng);
	})
);

server.tool(
	'ase_verify_uv',
	'Audit UV bounds, overlaps, coverage, color count, AND material/scale-aware artistic craft telemetry (style_mode, crispness histogram, occlusion-filtered focal checks, same-material 3D seams)',
	{
		doc_id: z.string().optional(),
		style_mode: z.enum(['auto', 'crisp_1x', 'hd_painterly_2x']).optional().default('auto'),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		if (!meta?.manifest) throw new Error('No .bbmodel synced for this document');
		const maxScale = Math.max(1, ...(Array.isArray(meta.manifest.scale) ? meta.manifest.scale : [meta.manifest.scale || 1]));
		const styleMode = args.style_mode === 'auto' ? (maxScale >= 2 ? 'hd_painterly_2x' : 'crisp_1x') : args.style_mode;
		const { faceOcclusionMap } = computeCubeAdjacencyAndOcclusion(meta.manifest);
		const buf = await exportCurrentPng(docId, true);
		const img = PNG.sync.read(buf);
		let mappedTotal = 0, mappedOpaque = 0, mappedEmpty = 0;
		let sumSat = 0, sumVal = 0, sumNbrDelta = 0, cntNbr = 0;
		let sumD2 = 0, cntD2 = 0;
		let zeroDeltaCnt = 0, tinyDeltaCnt = 0, midDeltaCnt = 0, crispDeltaCnt = 0, boldDeltaCnt = 0;
		let sumRestDelta = 0, cntRest = 0;
		let sumRunX = 0, cntRunX = 0, sumRunY = 0, cntRunY = 0;
		let flankRunXSum = 0, flankRunXCnt = 0;
		let flankDxSum = 0, flankDxCnt = 0, flankDySum = 0, flankDyCnt = 0;
		let orphanCount = 0;
		const uniqueColors = new Set();
		const colorFreq = new Map();
		const unpaintedFaces = [];
		const flat1ColorFaces = [];
		const dominantColorFaces = [];
		const horizontalStripeFaces = [];
		const lowDetailFocals = [];
		const flatRestFaces = [];
		const bandingCandidates = [];
		const seenUvRects = new Set();
		let sumFaceHueSpan = 0, sumFaceValSpan = 0, uniqueOpaqueFaceCount = 0, maxFaceTop1Pct = 0;

		const rgbToHsv = (r, g, b) => {
			const rn = r / 255, gn = g / 255, bn = b / 255;
			const mx = Math.max(rn, gn, bn), mn = Math.min(rn, gn, bn), d = mx - mn;
			let h = 0;
			if (d > 1e-6) {
				if (mx === rn) h = 60 * (((gn - bn) / d) % 6);
				else if (mx === gn) h = 60 * ((bn - rn) / d + 2);
				else h = 60 * ((rn - gn) / d + 4);
			}
			if (h < 0) h += 360;
			return { h, s: mx > 0 ? d / mx : 0, v: mx };
		};

		const readPx = (x, y) => {
			if (x < 0 || y < 0 || x >= img.width || y >= img.height) return null;
			const o = (y * img.width + x) * 4;
			return [img.data[o], img.data[o + 1], img.data[o + 2], img.data[o + 3]];
		};
		const rgbDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

		for (const f of meta.manifest.faces) {
			let fOpaque = 0, fTotal = 0;
			let fD1Sum = 0, fD1Cnt = 0;
			let fRunXSum = 0, fRunXCnt = 0;
			let fHSame = 0, fHTot = 0, fVSame = 0, fVTot = 0;
			const fColors = new Set();
			const fColorCounts = new Map();
			const fHues = [];
			let fMinV = 1, fMaxV = 0;
			const isAnatomyInterior = /jaw|beak:down|beakbottom:up|head2:down|hand.*:down|foot.*:down|paw.*:down|teeth|tooth|mane/i.test(f.id);
			const isRestFace = (f.world_normal_label === 'up' || f.world_normal_label === 'down') && !isAnatomyInterior;
			const rx = f.rect.x, ry = f.rect.y, rw = f.rect.w, rh = f.rect.h;
			const isFlank = !isRestFace && rw * rh >= 24;

			for (let ly = 0; ly < rh; ly++) {
				const py = ry + ly;
				if (py < 0 || py >= img.height) continue;
				let run = 0;
				let prevOpaque = null;
				for (let lx = 0; lx < rw; lx++) {
					const px = rx + lx;
					if (px < 0 || px >= img.width) continue;
					fTotal++; mappedTotal++;
					const p = readPx(px, py);
					if (p[3] > 0) {
						fOpaque++; mappedOpaque++;
						const hx = rgbToHex(p[0], p[1], p[2]);
						uniqueColors.add(hx);
						colorFreq.set(hx, (colorFreq.get(hx) || 0) + 1);
						fColors.add(hx);
						fColorCounts.set(hx, (fColorCounts.get(hx) || 0) + 1);
						const mx = Math.max(p[0], p[1], p[2]) / 255;
						const mn = Math.min(p[0], p[1], p[2]) / 255;
						sumSat += mx > 0 ? (mx - mn) / mx : 0;
						sumVal += mx;
						const hsv = rgbToHsv(p[0], p[1], p[2]);
						if (hsv.s > 0.05) fHues.push(hsv.h);
						if (hsv.v < fMinV) fMinV = hsv.v;
						if (hsv.v > fMaxV) fMaxV = hsv.v;

						if (prevOpaque) {
							const d = rgbDist(prevOpaque, p);
							if (d < 4) run++;
							else {
								sumRunX += run; cntRunX++;
								fRunXSum += run; fRunXCnt++;
								if (isFlank) { flankRunXSum += run; flankRunXCnt++; }
								run = 1;
							}
						} else {
							run = 1;
						}
						prevOpaque = p;

						if (lx + 1 < rw && px + 1 < img.width) {
							const q = readPx(px + 1, py);
							if (q && q[3] > 0) {
								const d = rgbDist(p, q);
								sumNbrDelta += d; cntNbr++;
								fD1Sum += d; fD1Cnt++;
								fHTot++;
								if (d === 0) { zeroDeltaCnt++; fHSame++; }
								else if (d < 8) tinyDeltaCnt++;
								else if (d < 28) midDeltaCnt++;
								else if (d < 75) crispDeltaCnt++;
								else boldDeltaCnt++;
								if (isRestFace) { sumRestDelta += d; cntRest++; }
								if (isFlank) { flankDxSum += d; flankDxCnt++; }
							}
						}
						if (ly + 1 < rh && py + 1 < img.height) {
							const q = readPx(px, py + 1);
							if (q && q[3] > 0) {
								const d = rgbDist(p, q);
								sumNbrDelta += d; cntNbr++;
								fD1Sum += d; fD1Cnt++;
								fVTot++;
								if (d === 0) { zeroDeltaCnt++; fVSame++; }
								else if (d < 8) tinyDeltaCnt++;
								else if (d < 28) midDeltaCnt++;
								else if (d < 75) crispDeltaCnt++;
								else boldDeltaCnt++;
								if (isRestFace) { sumRestDelta += d; cntRest++; }
								if (isFlank) { flankDySum += d; flankDyCnt++; }
							}
						}
						if (lx + 2 < rw && px + 2 < img.width) {
							const q = readPx(px + 2, py);
							if (q && q[3] > 0) { sumD2 += rgbDist(p, q); cntD2++; }
						}
						if (ly + 2 < rh && py + 2 < img.height) {
							const q = readPx(px, py + 2);
							if (q && q[3] > 0) { sumD2 += rgbDist(p, q); cntD2++; }
						}
						// Orphan check (all available 4-neighbors differ by > 18 ΔRGB)
						let nbrSeen = 0, nbrDiff = 0;
						for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
							const nlx = lx + dx, nly = ly + dy;
							if (nlx < 0 || nly < 0 || nlx >= rw || nly >= rh) continue;
							const q = readPx(rx + nlx, ry + nly);
							if (q && q[3] > 0) {
								nbrSeen++;
								if (rgbDist(p, q) > 18) nbrDiff++;
							}
						}
						if (nbrSeen >= 2 && nbrDiff === nbrSeen) orphanCount++;
					} else {
						if (run > 0) {
							sumRunX += run; cntRunX++;
							fRunXSum += run; fRunXCnt++;
							if (isFlank) { flankRunXSum += run; flankRunXCnt++; }
							run = 0;
						}
						prevOpaque = null;
						mappedEmpty++;
					}
				}
				if (run > 0) {
					sumRunX += run; cntRunX++;
					fRunXSum += run; fRunXCnt++;
					if (isFlank) { flankRunXSum += run; flankRunXCnt++; }
				}
			}

			for (let lx = 0; lx < rw; lx++) {
				const px = rx + lx;
				if (px < 0 || px >= img.width) continue;
				let run = 0;
				let prevOpaque = null;
				for (let ly = 0; ly < rh; ly++) {
					const py = ry + ly;
					if (py < 0 || py >= img.height) continue;
					const p = readPx(px, py);
					if (p[3] > 0) {
						if (prevOpaque) {
							const d = rgbDist(prevOpaque, p);
							if (d < 4) run++;
							else { sumRunY += run; cntRunY++; run = 1; }
						} else run = 1;
						prevOpaque = p;
					} else {
						if (run > 0) { sumRunY += run; cntRunY++; run = 0; }
						prevOpaque = null;
					}
				}
				if (run > 0) { sumRunY += run; cntRunY++; }
			}

			if (fTotal > 0 && fOpaque === 0) unpaintedFaces.push(f.id);
			const uvKey = `${rx},${ry},${rw},${rh}`;
			const occPct = faceOcclusionMap.get(f.id)?.occluded_pct || 0;
			if (!seenUvRects.has(uvKey) && fOpaque >= 4) {
				seenUvRects.add(uvKey);
				uniqueOpaqueFaceCount++;
				let hSpan = 0;
				if (fHues.length >= 2) {
					fHues.sort((a, b) => a - b);
					let maxGap = 360 - (fHues[fHues.length - 1] - fHues[0]);
					for (let i = 1; i < fHues.length; i++) maxGap = Math.max(maxGap, fHues[i] - fHues[i - 1]);
					hSpan = 360 - maxGap;
				}
				sumFaceHueSpan += hSpan;
				sumFaceValSpan += Math.max(0, fMaxV - fMinV);
				if (fColors.size <= 1) flat1ColorFaces.push(f.id);

				const isExcludedHonesty = f.face === 'down'
					|| /horn|tooth|teeth|fang|mouth|jaw|beak|foot|hand|paw|claw|nose|ear|mane/i.test(f.cube);
				if (fOpaque >= 24 && occPct < 75 && !isExcludedHonesty) {
					let maxCnt = 0;
					for (const cnt of fColorCounts.values()) if (cnt > maxCnt) maxCnt = cnt;
					const top1Pct = Number(((maxCnt / fOpaque) * 100).toFixed(1));
					if (top1Pct > maxFaceTop1Pct) maxFaceTop1Pct = top1Pct;
					const top1Limit = (f.face === 'up' || /frill.*:south/i.test(f.id)) ? 58.0 : 48.0;
					if (top1Pct > top1Limit) {
						dominantColorFaces.push({ id: f.id, top1_pct: top1Pct });
					}
					if (f.face !== 'up' && f.face !== 'down' && rw >= 5 && rh >= 4) {
						const hSamePct = Number(((fHSame / Math.max(1, fHTot)) * 100).toFixed(1));
						const vSamePct = Number(((fVSame / Math.max(1, fVTot)) * 100).toFixed(1));
						const hLimit = (rw <= 5 || /^chest:north$/i.test(f.id)) ? 52.0 : 42.0;
						if (hSamePct > hLimit && hSamePct > vSamePct * 1.35) {
							horizontalStripeFaces.push({ id: f.id, h_same_pct: hSamePct, v_same_pct: vSamePct });
						}
					}
				}
			}
			const isFocalCandidate = fTotal >= 16
				&& /head|beak|frill|eye/i.test(f.cube)
				&& f.face !== 'down'
				&& f.face !== 'up'
				&& !/horn|foot|hand|paw|claw|teeth|tooth/i.test(f.cube)
				&& !(f.cube.toLowerCase().includes('beak') && (f.face === 'north' || f.face === 'south'))
				&& !(f.cube.toLowerCase().includes('frill') && f.face !== 'north')
				&& occPct < 45;
			if (isFocalCandidate && fColors.size < 3) {
				lowDetailFocals.push(f.id);
			}
			const fD1 = fD1Sum / Math.max(1, fD1Cnt);
			if (isRestFace && fTotal >= 16 && fOpaque > 0 && fD1 < 3.5) {
				flatRestFaces.push(f.id);
			}
			const fRunX = fRunXSum / Math.max(1, fRunXCnt);
			if (rw >= 6 && fOpaque >= 12 && fRunX > 2.0 && !/horn/i.test(f.cube)) {
				bandingCandidates.push({ id: f.id, run_x: Number(fRunX.toFixed(2)) });
			}
		}

		bandingCandidates.sort((a, b) => b.run_x - a.run_x);

		const avgSat = Number((sumSat / Math.max(1, mappedOpaque)).toFixed(3));
		const avgVal = Number((sumVal / Math.max(1, mappedOpaque)).toFixed(3));
		const meanFaceHueSpan = Number((sumFaceHueSpan / Math.max(1, uniqueOpaqueFaceCount)).toFixed(1));
		const meanFaceValSpan = Number((sumFaceValSpan / Math.max(1, uniqueOpaqueFaceCount)).toFixed(3));
		const avgNbrDelta = Number((sumNbrDelta / Math.max(1, cntNbr)).toFixed(1));
		const restZoneDelta = Number((sumRestDelta / Math.max(1, cntRest)).toFixed(1));
		const avgRunX = Number((sumRunX / Math.max(1, cntRunX)).toFixed(2));
		const avgRunY = Number((sumRunY / Math.max(1, cntRunY)).toFixed(2));
		const flankRunX = Number((flankRunXSum / Math.max(1, flankRunXCnt)).toFixed(2));
		const flankDx = flankDxSum / Math.max(1, flankDxCnt);
		const flankDy = flankDySum / Math.max(1, flankDyCnt);
		const flankAnisotropy = Number((flankDy / Math.max(0.01, flankDx)).toFixed(2));
		const d2d1Ratio = Number(((sumD2 / Math.max(1, cntD2)) / Math.max(0.01, sumNbrDelta / Math.max(1, cntNbr))).toFixed(2));
		const orphanPct = Number(((orphanCount / Math.max(1, mappedOpaque)) * 100).toFixed(1));

		const sortedCounts = [...colorFreq.values()].sort((a, b) => b - a);
		const covAt = (pct) => {
			let acc = 0, n = 0;
			for (const c of sortedCounts) { acc += c; n++; if (acc >= mappedOpaque * pct) return n; }
			return n;
		};
		const c50Colors = covAt(0.5);
		const c80Colors = covAt(0.8);
		const c95Colors = covAt(0.95);
		const edgeDenom = Math.max(1, cntNbr);
		const zeroDeltaPct = Number(((zeroDeltaCnt / edgeDenom) * 100).toFixed(1));
		const tinyDeltaPct = Number(((tinyDeltaCnt / edgeDenom) * 100).toFixed(1));
		const midDeltaPct = Number(((midDeltaCnt / edgeDenom) * 100).toFixed(1));
		const crispDeltaPct = Number(((crispDeltaCnt / edgeDenom) * 100).toFixed(1));
		const boldDeltaPct = Number(((boldDeltaCnt / edgeDenom) * 100).toFixed(1));
		const seam3dAudit = audit3DSeams(buf, meta.manifest);

		const artWarnings = [];
		const maxC80 = styleMode === 'hd_painterly_2x' ? 55 : 32;
		const maxUniq = styleMode === 'hd_painterly_2x' ? 240 : 140;
		const maxTinyPct = styleMode === 'hd_painterly_2x' ? 18.0 : 14.0;
		if (mappedOpaque > 0 && (c80Colors > maxC80 || uniqueColors.size > maxUniq)) {
			artWarnings.push(`AIRBRUSH_BLOATED_PALETTE: style_mode=${styleMode}, unique_colors=${uniqueColors.size}, c80_colors=${c80Colors} — snap to a curated palette with ase_quantize`);
		}
		if (mappedOpaque > 0 && tinyDeltaPct > maxTinyPct) {
			artWarnings.push(`AIRBRUSH_MUD: style_mode=${styleMode}, tiny_delta_pct=${tinyDeltaPct}% (>${maxTinyPct}%) — eliminate blurry float gradients/alpha fog using discrete ramps & ase_quantize`);
		}
		if (mappedOpaque > 0 && zeroDeltaPct < 12.0) {
			artWarnings.push(`MISSING_CLUSTER_REST: zero_delta_pct=${zeroDeltaPct}% (<12%) — build readable crisp pixel clusters`);
		}
		if (mappedOpaque > 0 && cntRest > 0 && restZoneDelta < 4.0) {
			artWarnings.push(`FLAT_PLASTIC_REST_ZONE: rest_zone_delta=${restZoneDelta} (<4.0) — add crisp_scale_weave / tactile_hide midline volume & micro-grain on up/down faces`);
		}
		if (restZoneDelta > 24.0) {
			artWarnings.push(`NOISY_REST_ZONE: rest_zone_delta=${restZoneDelta} (>24.0) — calm up/down faces with crisp_scale_weave`);
		}
		if (flankRunXCnt > 0 && (flankRunX > 2.1 || flankAnisotropy > 2.15)) {
			artWarnings.push(`HORIZONTAL_BANDING: flank_run_x=${flankRunX}, flank_anisotropy=${flankAnisotropy} — replace flat contour bands with world_countershade + scalloped_arches / ase_project_3d`);
		}
		if (cntD2 > 0 && d2d1Ratio < 0.92) {
			artWarnings.push(`CHECKERBOARD_STATIC: d2_d1_ratio=${d2d1Ratio} (<0.92) — remove Bayer checkerboard and build cohesive organic clusters`);
		}
		if (mappedOpaque > 0 && uniqueColors.size < 20 && meta.manifest.faces.length >= 24) {
			artWarnings.push(`POSTERIZED_PALETTE: unique_colors=${uniqueColors.size} (<20) — use curated 3-5 ramp palette (24-80 colors)`);
		}
		if (avgNbrDelta > 45) {
			artWarnings.push(`HIGH_NOISE_TEXTURE: avg_neighbor_delta=${avgNbrDelta} (>45) — remove Bayer checkerboard or add transitional midtones`);
		}
		if (lowDetailFocals.length > 0) {
			artWarnings.push(`LOW_DETAIL_FOCAL: ${lowDetailFocals.length} focal faces have <3 colors (${lowDetailFocals.slice(0, 8).join(', ')})`);
		}
		if (avgSat > 0.45) {
			artWarnings.push(`OVERSATURATED_NATURALIST: avg_saturation=${avgSat} (>0.45) — mute base coats & harmonize palette for naturalism`);
		}
		if (flat1ColorFaces.length > 0) {
			artWarnings.push(`LAZY_FLAT_FACE: ${flat1ColorFaces.length} opaque faces have only 1 flat color (${flat1ColorFaces.slice(0, 12).join(', ')})`);
		}
		if (dominantColorFaces.length > 0) {
			dominantColorFaces.sort((a, b) => b.top1_pct - a.top1_pct);
			artWarnings.push(`FLAT_BACKGROUND_WALL: ${dominantColorFaces.length} visible faces have >48%/58% single flat color (${dominantColorFaces.slice(0, 12).map((d) => `${d.id}=${d.top1_pct}%`).join(', ')})`);
		}
		if (horizontalStripeFaces.length > 0) {
			horizontalStripeFaces.sort((a, b) => b.h_same_pct - a.h_same_pct);
			artWarnings.push(`UNIFORM_ROW_BANDING: ${horizontalStripeFaces.length} side faces show mechanical horizontal row stripes (${horizontalStripeFaces.slice(0, 12).map((d) => `${d.id}=h${d.h_same_pct}%/v${d.v_same_pct}%`).join(', ')})`);
		}

		return jsonText({
			style_mode: styleMode,
			uv_audit: meta.manifest.uv_audit,
			mapped_pixels: mappedTotal,
			opaque_pixels: mappedOpaque,
			empty_mapped_pixels: mappedEmpty,
			coverage_pct: Number(((mappedOpaque / Math.max(1, mappedTotal)) * 100).toFixed(2)),
			unique_colors: uniqueColors.size,
			c50_colors: c50Colors,
			c80_colors: c80Colors,
			c95_colors: c95Colors,
			zero_delta_pct: zeroDeltaPct,
			tiny_delta_pct: tinyDeltaPct,
			mid_delta_pct: midDeltaPct,
			crisp_delta_pct: crispDeltaPct,
			bold_delta_pct: boldDeltaPct,
			avg_saturation: avgSat,
			avg_value: avgVal,
			avg_neighbor_delta: avgNbrDelta,
			rest_zone_delta: restZoneDelta,
			avg_run_x: avgRunX,
			avg_run_y: avgRunY,
			flank_run_x: flankRunX,
			flank_anisotropy: flankAnisotropy,
			d2_d1_ratio: d2d1Ratio,
			orphan_pct: orphanPct,
			seam_3d_audit: seam3dAudit,
			worst_banding_faces: bandingCandidates.slice(0, 5),
			flat_rest_faces: flatRestFaces.slice(0, 12),
			low_detail_focals: lowDetailFocals.slice(0, 20),
			flat_1color_face_count: flat1ColorFaces.length,
			flat_1color_faces: flat1ColorFaces.slice(0, 40),
			max_face_top1_pct: maxFaceTop1Pct,
			dominant_color_faces: dominantColorFaces.slice(0, 40),
			horizontal_stripe_faces: horizontalStripeFaces.slice(0, 40),
			mean_face_hue_span: meanFaceHueSpan,
			mean_face_val_span: meanFaceValSpan,
			art_warnings: artWarnings,
			unpainted_faces: unpaintedFaces.slice(0, 40),
			unpainted_face_count: unpaintedFaces.length,
		});
	})
);

// ========================
// Palette & Color Mode Tools
// ========================
server.tool('ase_palette_list', 'List all 64 built-in Aseprite pixel-art palettes and style profiles', {}, safeTool(async () => {
	return jsonText({
		palettes: listBuiltinPalettes(),
		styles: Object.values(STYLE_PROFILES).map((s) => ({ id: s.id, description: s.description })),
	});
}));

server.tool(
	'ase_palette_load',
	'Load a built-in Aseprite palette (e.g. "db32", "edg32", "pico-8", "minecraft") or custom .gpl/.pal/.ase file',
	{ doc_id: z.string().optional(), name_or_path: z.string() },
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const p = resolvePalettePath(args.name_or_path);
		if (p.toLowerCase().endsWith('.gpl')) {
			const gpl = parseGpl(p);
			const res = await client.rpc('palette.set', {
				doc_id: docId,
				colors: gpl.colors.map((c) => c.hex),
			});
			return jsonText({ loaded: p, name: gpl.name, count: gpl.colors.length, entries: res.entries });
		}
		const res = await client.rpc('palette.load_file', { doc_id: docId, path: p });
		return jsonText({ loaded: p, count: res.entries.length, entries: res.entries });
	})
);

server.tool(
	'ase_palette_ramp',
	'Generate sector-aware perceptual OKLCH hue-shifted ramps (single base via `ramps`) OR F&A-style multi-anchor smooth bridge ramps (via `anchors`: [dark, mid, light]) with optional ambient harmonization',
	{
		doc_id: z.string().optional(),
		ramps: z.record(z.string()).optional().default({}),
		anchors: z.record(z.array(z.string()).min(2).max(6)).optional(),
		steps: z.number().int().min(3).max(16).optional().default(6),
		shadow_hue_shift: z.number().optional(),
		highlight_hue_shift: z.number().optional(),
		contrast: z.number().optional().default(0.30),
		harmonize_tint: z.string().optional(),
		harmonize_amount: z.number().min(0).max(0.6).optional().default(0),
		extra_colors: z.array(z.string()).optional().default([]),
		apply_to_sprite: z.boolean().optional().default(true),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const generated = {};
		for (const [name, baseHex] of Object.entries(args.ramps || {})) {
			generated[name] = generateHueShiftedRamp(baseHex, {
				steps: args.steps,
				shadow_hue_shift: args.shadow_hue_shift,
				highlight_hue_shift: args.highlight_hue_shift,
				contrast: args.contrast,
				harmonize_tint: args.harmonize_tint,
				harmonize_amount: args.harmonize_amount,
			});
		}
		for (const [name, anchorList] of Object.entries(args.anchors || {})) {
			generated[name] = generateBridgeRamp(anchorList, {
				steps: args.steps,
				harmonize_tint: args.harmonize_tint,
				harmonize_amount: args.harmonize_amount,
			});
		}
		if (Object.keys(generated).length === 0) {
			throw new Error('Provide at least one entry in `ramps` or `anchors`.');
		}
		const built = buildPaletteFromRamps(generated, args.extra_colors);
		const meta = docMeta.get(docId);
		if (args.apply_to_sprite) {
			if (meta) meta.ramps = built.ramps;
			await client.rpc('palette.set', {
				doc_id: docId,
				colors: built.entries.map((e) => ({ r: hexToRgb(e.hex).r, g: hexToRgb(e.hex).g, b: hexToRgb(e.hex).b, a: e.a })),
				ramps: built.ramps,
			});
		}
		return jsonText({ palette_size: built.entries.length, ramps: built.ramps });
	})
);

server.tool(
	'ase_palette_swap',
	'Remap colors/ramps to create instant variants (e.g. juvenile/desert/volcanic skins) across entire sprite or locked UV region',
	{
		doc_id: z.string().optional(),
		swaps: z.array(z.object({
			from: z.string().optional(),
			to: z.string(),
			from_index: z.number().int().optional(),
			to_index: z.number().int().optional(),
		})).optional(),
		ramp_swap: z.object({
			ramp_name: z.string(),
			new_base_hex: z.string(),
			steps: z.number().int().optional(),
			shadow_hue_shift: z.number().optional(),
			highlight_hue_shift: z.number().optional(),
		}).optional(),
		region: z.any().optional(),
		layer: z.string().optional(),
		tolerance: z.number().optional().default(8),
		remap_palette_only: z.boolean().optional().default(false),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const reg = getEffectiveRegion(docId, args.region);
		let swaps = args.swaps || [];
		if (args.ramp_swap) {
			const rInfo = meta?.ramps?.[args.ramp_swap.ramp_name];
			if (!rInfo) throw new Error(`Named ramp "${args.ramp_swap.ramp_name}" not found`);
			const newColors = generateHueShiftedRamp(args.ramp_swap.new_base_hex, {
				steps: args.ramp_swap.steps || rInfo.colors.length,
				shadow_hue_shift: args.ramp_swap.shadow_hue_shift ?? 26,
				highlight_hue_shift: args.ramp_swap.highlight_hue_shift ?? 18,
			});
			swaps = rInfo.colors.map((oldHex, i) => ({
				from: oldHex,
				to: newColors[Math.min(i, newColors.length - 1)],
				from_index: rInfo.indices?.[i],
			}));
			rInfo.colors = newColors;
		}
		const res = await client.rpc('palette.swap', {
			doc_id: docId,
			swaps,
			rects: reg.rects,
			layer: args.layer,
			tolerance: args.tolerance,
			remap_palette_only: args.remap_palette_only,
		});
		return jsonText({ ...res, swap_count: swaps.length });
	})
);

server.tool(
	'ase_palette_preview',
	'Render a labeled PNG swatch sheet of the sprite palette and named hue-shifted ramps',
	{ doc_id: z.string().optional(), save_path: z.string().optional() },
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const pal = await client.rpc('palette.get', { doc_id: docId });
		const png = renderPalettePreview(pal.entries, meta?.ramps || pal.ramps || {}, meta?.manifest?.model_name || 'PALETTE');
		if (args.save_path) {
			fs.mkdirSync(path.dirname(args.save_path), { recursive: true });
			fs.writeFileSync(args.save_path, png);
		}
		return imageAndJson({ palette_size: pal.entries.length, ramps: Object.keys(meta?.ramps || {}) }, png);
	})
);

server.tool(
	'ase_color_mode',
	'Convert sprite between RGB, INDEXED (with Bayer ordered or Floyd-Steinberg dithering), and GRAYSCALE',
	{
		doc_id: z.string().optional(),
		mode: z.enum(['RGB', 'INDEXED', 'GRAYSCALE']),
		dithering: z.enum(['none', 'ordered', 'old', 'error-diffusion']).optional().default('none'),
		dithering_matrix: z.enum(['bayer2x2', 'bayer4x4', 'bayer8x8']).optional(),
		dithering_factor: z.number().min(0).max(1).optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		return jsonText(await client.rpc('doc.color_mode', { doc_id: docId, ...args }));
	})
);

// ========================
// Layers, Frames & Undo
// ========================
server.tool('ase_layer_list', 'List all layers and groups with opacity, visibility, and blend modes', { doc_id: z.string().optional() }, safeTool(async (args) => {
	const docId = await resolveDocId(args.doc_id);
	return jsonText(await client.rpc('layer.list', { doc_id: docId }));
}));

server.tool(
	'ase_layer_manage',
	'Create, update, delete, duplicate, select, merge_down, or flatten layers/groups (supports all 19+ Aseprite blend modes)',
	{
		doc_id: z.string().optional(),
		action: z.enum(['create', 'update', 'delete', 'select', 'duplicate', 'merge_down', 'flatten']),
		name: z.string().optional(),
		target: z.string().optional(),
		new_name: z.string().optional(),
		parent: z.string().optional(),
		is_group: z.boolean().optional(),
		blend_mode: z.string().optional(),
		opacity: z.number().min(0).max(255).optional(),
		visible: z.boolean().optional(),
		editable: z.boolean().optional(),
		stack_index: z.number().int().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		return jsonText(await client.rpc('layer.manage', { doc_id: docId, ...args }));
	})
);

server.tool(
	'ase_frame_manage',
	'Manage animation frames/flipbooks (add, duplicate, delete, duration, tag, select, export_strip)',
	{
		doc_id: z.string().optional(),
		action: z.enum(['add', 'duplicate', 'delete', 'duration', 'tag', 'select', 'export_strip']),
		frame: z.number().int().optional(),
		from_frame: z.number().int().optional(),
		to_frame: z.number().int().optional(),
		duration: z.number().optional(),
		name: z.string().optional(),
		ani_dir: z.enum(['forward', 'reverse', 'ping_pong']).optional(),
		path: z.string().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		return jsonText(await client.rpc('frame.manage', { doc_id: docId, ...args }));
	})
);

server.tool('ase_undo', 'Undo last Aseprite transaction', { doc_id: z.string().optional() }, safeTool(async (args) => {
	const docId = await resolveDocId(args.doc_id);
	return jsonText(await client.rpc('doc.undo', { doc_id: docId }));
}));

server.tool('ase_redo', 'Redo last undone Aseprite transaction', { doc_id: z.string().optional() }, safeTool(async (args) => {
	const docId = await resolveDocId(args.doc_id);
	return jsonText(await client.rpc('doc.redo', { doc_id: docId }));
}));

// ========================
// Drawing, Shading, Patterns, Filters & Styles
// ========================
server.tool(
	'ase_draw',
	'Run native Aseprite drawing tools (pencil, line, curve, rectangle, filled_rectangle, ellipse, filled_ellipse, polygon, contour, paint_bucket, eraser, jumble, blur, spray) strictly masked to a UV region',
	{
		doc_id: z.string().optional(),
		tool: z.string().default('pencil'),
		color: z.string().optional(),
		bg_color: z.string().optional(),
		points: z.array(z.object({ x: z.number(), y: z.number() })).optional().default([]),
		brush_size: z.number().int().optional(),
		brush_type: z.enum(['circle', 'square']).optional(),
		opacity: z.number().int().min(0).max(255).optional(),
		ink: z.enum(['simple', 'alpha_compositing', 'copy_color', 'lock_alpha', 'shading']).optional(),
		pixel_perfect: z.boolean().optional().default(true),
		tolerance: z.number().int().optional(),
		contiguous: z.boolean().optional(),
		layer: z.string().optional(),
		frame: z.number().int().optional(),
		region: z.any().optional(),
		fill_region: z.boolean().optional().default(false),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const reg = getEffectiveRegion(docId, args.region);
		if (args.fill_region && args.color) {
			return jsonText(await client.rpc('paint.fill_rects', {
				doc_id: docId,
				color: args.color,
				rects: reg.rects,
				layer: args.layer,
				frame: args.frame,
			}));
		}
		return jsonText(await client.rpc('paint.use_tool', {
			doc_id: docId,
			tool: args.tool,
			color: args.color,
			bg_color: args.bg_color,
			points: args.points,
			brush_size: args.brush_size,
			brush_type: args.brush_type,
			opacity: args.opacity,
			ink: args.ink,
			pixel_perfect: args.pixel_perfect,
			tolerance: args.tolerance,
			contiguous: args.contiguous,
			layer: args.layer,
			frame: args.frame,
			rects: reg.rects,
		}));
	})
);

server.tool(
	'ase_inspect_3d_net',
	'Render zoomed unfolded T-cross 3D cube nets showing shared 3D edge adjacency colors, coordinate ticks, and crimson-hatched 3D pixel occlusion maps',
	{
		doc_id: z.string().optional(),
		cubes: z.union([z.string(), z.array(z.string())]),
		zoom: z.number().optional().default(12),
		show_occlusion: z.boolean().optional().default(true),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		if (!meta?.manifest) throw new Error('No .bbmodel synced for this document');
		const buf = await exportCurrentPng(docId, true);
		const res = render3DNetSheet(buf, meta.manifest, args.cubes, {
			zoom: args.zoom,
			show_occlusion: args.show_occlusion,
		});
		if (args.save_path) {
			fs.mkdirSync(path.dirname(args.save_path), { recursive: true });
			fs.writeFileSync(args.save_path, res.pngBuffer);
		}
		return imageAndJson({ cubes: res.cubes, save_path: args.save_path || null }, res.pngBuffer);
	})
);

server.tool(
	'ase_paint_net',
	'Atomically paint multiple faces of a 3D cube net using exact-dimension ASCII grids in one batched RPC call (strict_size catches dimension mismatches; supports mirror_pair safely on shared UVs)',
	{
		doc_id: z.string().optional(),
		legend: z.record(z.string()).optional().default({}),
		strict_size: z.boolean().optional().default(true),
		layer: z.string().optional(),
		frame: z.number().int().optional(),
		faces: z.array(z.object({
			face: z.string(),
			rows: z.array(z.string()),
			legend: z.record(z.string()).optional(),
			offset_x: z.number().int().optional().default(0),
			offset_y: z.number().int().optional().default(0),
			mirror_pair: z.boolean().optional().default(true),
			blend: z.enum(['replace', 'alpha']).optional().default('replace'),
		})).min(1),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		if (!meta?.manifest) throw new Error('No .bbmodel synced for this document');

		const parseDirective = (spec) => {
			if (!spec || spec === 'skip' || spec === 'none') return null;
			if (spec === 'erase') return { color: '#00000000' };
			const low = spec.toLowerCase();
			if (low.startsWith('darken:')) {
				const pct = Number(spec.slice(7));
				return { op: 'darken', amount: Math.max(0, Math.min(1, pct > 1 ? pct / 100 : pct)) };
			}
			if (low.startsWith('lighten:')) {
				const pct = Number(spec.slice(8));
				return { op: 'lighten', amount: Math.max(0, Math.min(1, pct > 1 ? pct / 100 : pct)) };
			}
			if (low.startsWith('tint:')) {
				const parts = spec.split(':');
				const col = parts[1];
				const pct = Number(parts[2] ?? 40);
				return { op: 'tint', color: col, alpha: Math.max(0, Math.min(1, pct > 1 ? pct / 100 : pct)) };
			}
			return { color: spec };
		};

		const replacePixels = [];
		const alphaPixels = [];
		const targetRects = [];
		const paintedFaces = [];

		for (const entry of args.faces) {
			const reg = getRegionOrAllFaces(docId, `face:${entry.face}`);
			if (reg.faces.length === 0) throw new Error(`Face "${entry.face}" not found`);
			const primary = reg.faces[0];
			const ox = entry.offset_x || 0;
			const oy = entry.offset_y || 0;

			if (args.strict_size && ox === 0 && oy === 0) {
				if (entry.rows.length !== primary.rect.h) {
					throw new Error(`Size mismatch on face "${primary.id}": got ${entry.rows.length} rows, expected height ${primary.rect.h} (${primary.rect.w}x${primary.rect.h})`);
				}
				for (let ry = 0; ry < entry.rows.length; ry++) {
					if (entry.rows[ry].length !== primary.rect.w) {
						throw new Error(`Size mismatch on face "${primary.id}" row ${ry}: got ${entry.rows[ry].length} chars, expected width ${primary.rect.w} (${primary.rect.w}x${primary.rect.h})`);
					}
				}
			}

			const rawMirror = entry.mirror_pair !== false && primary.mirror_pair
				? meta.manifest.faces.find((f) => f.id === primary.mirror_pair)
				: null;
			const sameUvRect = rawMirror
				&& rawMirror.rect.x === primary.rect.x
				&& rawMirror.rect.y === primary.rect.y
				&& rawMirror.rect.w === primary.rect.w
				&& rawMirror.rect.h === primary.rect.h;
			const mirrorFace = sameUvRect ? null : rawMirror;

			targetRects.push({ ...primary.rect });
			if (mirrorFace) targetRects.push({ ...mirrorFace.rect });

			const mergedLegend = { ...(args.legend || {}), ...(entry.legend || {}) };
			const bucket = entry.blend === 'alpha' ? alphaPixels : replacePixels;

			for (let ry = 0; ry < entry.rows.length; ry++) {
				const row = entry.rows[ry];
				for (let rx = 0; rx < row.length; rx++) {
					const ch = row[rx];
					const spec = mergedLegend[ch];
					if (spec === undefined) continue;
					const dir = parseDirective(spec);
					if (!dir) continue;
					const lx = ox + rx;
					const ly = oy + ry;
					if (lx >= 0 && lx < primary.rect.w && ly >= 0 && ly < primary.rect.h) {
						bucket.push({ x: primary.rect.x + lx, y: primary.rect.y + ly, ...dir });
					}
					if (mirrorFace) {
						const mlx = mirrorFace.rect.w - 1 - lx;
						if (mlx >= 0 && mlx < mirrorFace.rect.w && ly >= 0 && ly < mirrorFace.rect.h) {
							bucket.push({ x: mirrorFace.rect.x + mlx, y: mirrorFace.rect.y + ly, ...dir });
						}
					}
				}
			}
			paintedFaces.push({ primary: primary.id, mirrored: mirrorFace?.id || null });
		}

		let pixelsWritten = 0;
		if (replacePixels.length > 0) {
			const res = await client.rpc('paint.pixels', {
				doc_id: docId,
				pixels: replacePixels,
				rects: targetRects,
				blend: 'replace',
				layer: args.layer,
				frame: args.frame,
			});
			pixelsWritten += res?.pixels_written ?? replacePixels.length;
		}
		if (alphaPixels.length > 0) {
			const res = await client.rpc('paint.pixels', {
				doc_id: docId,
				pixels: alphaPixels,
				rects: targetRects,
				blend: 'alpha',
				layer: args.layer,
				frame: args.frame,
			});
			pixelsWritten += res?.pixels_written ?? alphaPixels.length;
		}
		return jsonText({ painted_faces: paintedFaces, pixels_written: pixelsWritten, face_count: paintedFaces.length });
	})
);

server.tool(
	'ase_paint_grid',
	'Stamp crisp pixel art or translucent glazes inside a face/region using local (0..w-1, 0..h-1) ASCII rows; supports #rrggbbaa, darken:<pct>, lighten:<pct>, tint:#hex:<pct>, blend="alpha", and mirror_pair=true',
	{
		doc_id: z.string().optional(),
		face: z.string(),
		rows: z.array(z.string()),
		legend: z.record(z.string()),
		offset_x: z.number().int().optional().default(0),
		offset_y: z.number().int().optional().default(0),
		mirror_pair: z.boolean().optional().default(true),
		blend: z.enum(['replace', 'alpha']).optional().default('replace'),
		layer: z.string().optional(),
		frame: z.number().int().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const reg = getRegionOrAllFaces(docId, `face:${args.face}`);
		if (reg.faces.length === 0) throw new Error(`Face "${args.face}" not found`);
		const primary = reg.faces[0];
		const meta = docMeta.get(docId);
		const rawMirror = args.mirror_pair && primary.mirror_pair
			? meta.manifest.faces.find((f) => f.id === primary.mirror_pair)
			: null;
		const sameUvRect = rawMirror
			&& rawMirror.rect.x === primary.rect.x
			&& rawMirror.rect.y === primary.rect.y
			&& rawMirror.rect.w === primary.rect.w
			&& rawMirror.rect.h === primary.rect.h;
		const mirrorFace = sameUvRect ? null : rawMirror;

		const parseDirective = (spec) => {
			if (!spec || spec === 'skip' || spec === 'none') return null;
			if (spec === 'erase') return { color: '#00000000' };
			const low = spec.toLowerCase();
			if (low.startsWith('darken:')) {
				const pct = Number(spec.slice(7));
				return { op: 'darken', amount: Math.max(0, Math.min(1, pct > 1 ? pct / 100 : pct)) };
			}
			if (low.startsWith('lighten:')) {
				const pct = Number(spec.slice(8));
				return { op: 'lighten', amount: Math.max(0, Math.min(1, pct > 1 ? pct / 100 : pct)) };
			}
			if (low.startsWith('tint:')) {
				const parts = spec.split(':');
				const col = parts[1];
				const pct = Number(parts[2] ?? 40);
				return { op: 'tint', color: col, alpha: Math.max(0, Math.min(1, pct > 1 ? pct / 100 : pct)) };
			}
			return { color: spec };
		};

		const pixels = [];
		const targetRects = [{ ...primary.rect }];
		if (mirrorFace) targetRects.push({ ...mirrorFace.rect });

		for (let ry = 0; ry < args.rows.length; ry++) {
			const row = args.rows[ry];
			for (let rx = 0; rx < row.length; rx++) {
				const ch = row[rx];
				const dir = parseDirective(args.legend[ch]);
				if (!dir) continue;
				const lx = args.offset_x + rx;
				const ly = args.offset_y + ry;
				if (lx >= 0 && lx < primary.rect.w && ly >= 0 && ly < primary.rect.h) {
					pixels.push({ x: primary.rect.x + lx, y: primary.rect.y + ly, ...dir });
				}
				if (mirrorFace) {
					const mlx = mirrorFace.rect.w - 1 - lx;
					if (mlx >= 0 && mlx < mirrorFace.rect.w && ly >= 0 && ly < mirrorFace.rect.h) {
						pixels.push({ x: mirrorFace.rect.x + mlx, y: mirrorFace.rect.y + ly, ...dir });
					}
				}
			}
		}

		const res = await client.rpc('paint.pixels', {
			doc_id: docId,
			pixels,
			rects: targetRects,
			blend: args.blend,
			layer: args.layer,
			frame: args.frame,
		});
		return jsonText({ ...res, primary_face: primary.id, mirrored_face: mirrorFace?.id || null });
	})
);

server.tool(
	'ase_paint_strokes',
	'Paint soft-alpha painterly curves, polylines, ellipses, and feathered halo spots in local face coords (0..w-1, 0..h-1) with automatic bilateral mirror_pair (safe on shared UVs) and optional manual AA',
	{
		doc_id: z.string().optional(),
		face: z.string(),
		strokes: z.array(z.object({
			kind: z.enum(['polyline', 'curve', 'ellipse', 'spot']),
			points: z.array(z.object({ x: z.number(), y: z.number() })).min(1),
			color: z.string(),
			opacity: z.number().min(0).max(1).optional().default(1),
			radius: z.number().min(0.1).max(12).optional().default(0.6),
			feather: z.number().min(0).max(1).optional().default(0.35),
			fill: z.boolean().optional().default(false),
		})).min(1),
		mirror_pair: z.boolean().optional().default(true),
		manual_aa: z.boolean().optional().default(false),
		layer: z.string().optional(),
		frame: z.number().int().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const reg = getRegionOrAllFaces(docId, `face:${args.face}`);
		if (reg.faces.length === 0) throw new Error(`Face "${args.face}" not found`);
		const primary = reg.faces[0];
		const meta = docMeta.get(docId);
		const rawMirror = args.mirror_pair && primary.mirror_pair
			? meta.manifest.faces.find((f) => f.id === primary.mirror_pair)
			: null;
		const sameUvRect = rawMirror
			&& rawMirror.rect.x === primary.rect.x
			&& rawMirror.rect.y === primary.rect.y
			&& rawMirror.rect.w === primary.rect.w
			&& rawMirror.rect.h === primary.rect.h;
		const mirrorFace = sameUvRect ? null : rawMirror;

		const distToSeg = (px, py, a, b) => {
			const dx = b.x - a.x, dy = b.y - a.y;
			const len2 = dx * dx + dy * dy;
			if (len2 < 1e-6) return Math.hypot(px - a.x, py - a.y);
			const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2));
			return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
		};

		const sampleCurve = (pts) => {
			if (pts.length <= 2) return pts;
			const out = [];
			const steps = 16;
			if (pts.length === 3) {
				const [p0, p1, p2] = pts;
				for (let i = 0; i <= steps; i++) {
					const t = i / steps, mt = 1 - t;
					out.push({
						x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
						y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
					});
				}
				return out;
			}
			// Catmull-Rom spline for 4+ control points
			for (let s = 0; s < pts.length - 1; s++) {
				const p0 = pts[Math.max(0, s - 1)];
				const p1 = pts[s];
				const p2 = pts[s + 1];
				const p3 = pts[Math.min(pts.length - 1, s + 2)];
				for (let i = 0; i < (s === pts.length - 2 ? steps + 1 : steps); i++) {
					const t = i / steps, t2 = t * t, t3 = t2 * t;
					out.push({
						x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
						y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
					});
				}
			}
			return out;
		};

		const pixels = [];
		const targetRects = [{ ...primary.rect }];
		if (mirrorFace) targetRects.push({ ...mirrorFace.rect });

		const rw = primary.rect.w, rh = primary.rect.h;
		for (const st of args.strokes) {
			const rgb = hexToRgb(st.color);
			const baseAlpha = (rgb.a / 255) * (st.opacity ?? 1);
			const rad = st.radius ?? 0.6;
			const feather = st.feather ?? 0.35;
			const innerR = rad * (1 - feather);
			const outerR = rad * (1 + feather * 0.9);
			const sampled = st.kind === 'curve' ? sampleCurve(st.points) : st.points;

			for (let ly = 0; ly < rh; ly++) {
				for (let lx = 0; lx < rw; lx++) {
					let cov = 0;
					if (st.kind === 'spot') {
						const c = st.points[0];
						const d = Math.hypot(lx - c.x, ly - c.y);
						if (d <= innerR) cov = 1;
						else if (d < outerR) cov = 1 - (d - innerR) / Math.max(0.05, outerR - innerR);
					} else if (st.kind === 'ellipse') {
						const p0 = st.points[0];
						const p1 = st.points[1] || { x: p0.x + rad * 2, y: p0.y + rad * 2 };
						const cx = (p0.x + p1.x) * 0.5, cy = (p0.y + p1.y) * 0.5;
						const rx = Math.max(0.3, Math.abs(p1.x - p0.x) * 0.5);
						const ry = Math.max(0.3, Math.abs(p1.y - p0.y) * 0.5);
						const nd = Math.hypot((lx - cx) / rx, (ly - cy) / ry);
						if (st.fill) {
							const edge = 1 + feather * 0.35;
							if (nd <= 1 - feather * 0.25) cov = 1;
							else if (nd < edge) cov = 1 - (nd - (1 - feather * 0.25)) / Math.max(0.05, edge - (1 - feather * 0.25));
						} else {
							const pxDist = Math.abs(nd - 1) * Math.min(rx, ry);
							if (pxDist <= innerR) cov = 1;
							else if (pxDist < outerR) cov = 1 - (pxDist - innerR) / Math.max(0.05, outerR - innerR);
						}
					} else {
						// polyline / curve
						let minD = Infinity;
						if (sampled.length === 1) {
							minD = Math.hypot(lx - sampled[0].x, ly - sampled[0].y);
						} else {
							for (let i = 0; i < sampled.length - 1; i++) {
								const d = distToSeg(lx, ly, sampled[i], sampled[i + 1]);
								if (d < minD) minD = d;
							}
						}
						if (minD <= innerR) cov = 1;
						else if (minD < outerR) cov = 1 - (minD - innerR) / Math.max(0.05, outerR - innerR);
					}
					if (cov > 0.04) {
						const alpha = Math.max(1, Math.min(255, Math.round(cov * baseAlpha * 255)));
						const hex = rgbToHex(rgb.r, rgb.g, rgb.b, alpha);
						pixels.push({ x: primary.rect.x + lx, y: primary.rect.y + ly, color: hex });
						if (mirrorFace) {
							const mlx = mirrorFace.rect.w - 1 - lx;
							if (mlx >= 0 && mlx < mirrorFace.rect.w) {
								pixels.push({ x: mirrorFace.rect.x + mlx, y: mirrorFace.rect.y + ly, color: hex });
							}
						}
					}
				}
			}
		}

		const res = await client.rpc('paint.pixels', {
			doc_id: docId,
			pixels,
			rects: targetRects,
			blend: 'alpha',
			layer: args.layer,
			frame: args.frame,
		});

		if (args.manual_aa) {
			const facesForAA = mirrorFace ? [primary, mirrorFace] : [primary];
			const srcBuf = await exportCurrentPng(docId, true);
			const aaBuf = applyManualAA(srcBuf, facesForAA, { threshold: 42, strength: 0.34 });
			await importPngBuffer(docId, aaBuf, args.layer || 'Base', targetRects, args.frame || 1);
		}
		return jsonText({ ...res, primary_face: primary.id, mirrored_face: mirrorFace?.id || null, shared_uv_skipped_mirror: sameUvRect });
	})
);

server.tool(
	'ase_gradient',
	'Render a native Aseprite linear or radial gradient with ordered Bayer dithering strictly masked to a UV region (uses patched headless Aseprite)',
	{
		doc_id: z.string().optional(),
		from_color: z.string(),
		to_color: z.string(),
		p0: z.object({ x: z.number(), y: z.number() }),
		p1: z.object({ x: z.number(), y: z.number() }),
		gradient_type: z.enum(['linear', 'radial']).optional().default('linear'),
		dithering_matrix: z.enum(['none', 'bayer2x2', 'bayer4x4', 'bayer8x8']).optional().default('bayer4x4'),
		layer: z.string().optional(),
		region: z.any().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const reg = getEffectiveRegion(docId, args.region);
		return jsonText(await client.rpc('paint.use_tool', {
			doc_id: docId,
			tool: 'gradient',
			color: args.from_color,
			bg_color: args.to_color,
			points: [args.p0, args.p1],
			gradient_type: args.gradient_type,
			dithering_matrix: args.dithering_matrix,
			layer: args.layer,
			rects: reg.rects,
		}));
	})
);

server.tool(
	'ase_shade_stroke',
	'Paint with Aseprite native ShadingInk to step pixels up (direction="lighter") or down (direction="darker") a hue-shifted ramp strictly inside a UV region',
	{
		doc_id: z.string().optional(),
		ramp_name: z.string().optional(),
		shading_colors: z.array(z.string()).optional(),
		direction: z.enum(['darker', 'lighter']).optional().default('darker'),
		points: z.array(z.object({ x: z.number(), y: z.number() })),
		brush_size: z.number().int().optional().default(1),
		layer: z.string().optional(),
		region: z.any().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const reg = getEffectiveRegion(docId, args.region);
		let colors = args.shading_colors;
		if (!colors && args.ramp_name) {
			colors = meta?.ramps?.[args.ramp_name]?.colors;
			if (!colors) throw new Error(`Named ramp "${args.ramp_name}" not found`);
		}
		if (!colors || colors.length < 2) throw new Error('Provide ramp_name or at least 2 shading_colors');
		// In Aseprite ShadingInk: Left button maps i -> i-1 (darker), Right button maps i -> i+1 (lighter)
		return jsonText(await client.rpc('paint.use_tool', {
			doc_id: docId,
			tool: 'pencil',
			ink: 'shading',
			button: args.direction === 'lighter' ? 'right' : 'left',
			shading_colors: colors,
			points: args.points,
			brush_size: args.brush_size,
			layer: args.layer,
			rects: reg.rects,
		}));
	})
);

server.tool(
	'ase_render_ortho',
	'Render Blockbench-aligned orthographic 3D blueprint/textured contact sheets (side_right, top, front, bottom) showing joined cubes as ONE unified 3D creature with cube seam boxes and pixel rulers',
	{
		doc_id: z.string().optional(),
		region: z.any().optional(),
		views: z.array(z.enum(['side_right', 'side_left', 'top', 'bottom', 'front', 'back'])).optional().default(['side_right', 'top', 'front', 'bottom']),
		mode: z.enum(['textured', 'blueprint', 'both']).optional().default('textured'),
		fit_region: z.boolean().optional().default(false),
		show_seams: z.boolean().optional().default(true),
		normal_min: z.number().optional().default(0.35),
		cell_width: z.number().int().optional().default(480),
		cell_height: z.number().int().optional().default(360),
		save_path: z.string().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		if (!meta?.manifest) throw new Error('No .bbmodel synced for this document');
		const reg = getRegionOrAllFaces(docId, args.region || 'mapped');
		const srcBuf = await exportCurrentPng(docId, true);
		const rendered = renderOrthoSheet(srcBuf, meta.manifest, reg.faces, args);
		if (args.save_path) {
			fs.mkdirSync(path.dirname(args.save_path), { recursive: true });
			fs.writeFileSync(args.save_path, rendered.pngBuffer);
		}
		return imageAndJson({
			doc_id: docId,
			save_path: args.save_path || null,
			views_meta: rendered.views_meta,
		}, rendered.pngBuffer);
	})
);

server.tool(
	'ase_project_3d',
	'Project crisp 3D-space pixel-art ASCII rows (with step_dark/step_light/shade:<ramp>) and/or graphic vector motifs (curve, polyline, ellipse, crescent, arch, spot, rosette, band) seamlessly across joined cubes',
	{
		doc_id: z.string().optional(),
		view: z.enum(['side_right', 'side_left', 'top', 'bottom', 'front', 'back']).optional().default('side_right'),
		region: z.any().optional(),
		fit_region: z.boolean().optional().default(false),
		symmetric: z.boolean().optional().default(true),
		depth_mode: z.enum(['surface', 'all']).optional().default('surface'),
		depth_tolerance: z.number().optional().default(0.75),
		normal_min: z.number().optional().default(0.35),
		rows: z.array(z.string()).optional(),
		legend: z.record(z.string()).optional(),
		offset_x: z.number().int().optional().default(0),
		offset_y: z.number().int().optional().default(0),
		strokes: z.array(z.object({
			kind: z.enum(['curve', 'polyline', 'ellipse', 'crescent', 'arch', 'spot', 'rosette', 'band']),
			points: z.array(z.object({ x: z.number(), y: z.number() })).optional(),
			center: z.object({ x: z.number(), y: z.number() }).optional(),
			x0: z.number().optional(),
			x1: z.number().optional(),
			y0: z.number().optional(),
			y1: z.number().optional(),
			y_base: z.number().optional(),
			y_peak: z.number().optional(),
			thickness: z.number().optional(),
			rx: z.number().optional(),
			ry: z.number().optional(),
			inner_offset: z.object({ dx: z.number().optional(), dy: z.number().optional() }).optional(),
			inner_scale: z.number().optional(),
			gap_angle: z.number().optional(),
			gap_width: z.number().optional(),
			wave_amp: z.number().optional(),
			wave_freq: z.number().optional(),
			phase: z.number().optional(),
			color: z.string().optional(),
			inner_color: z.string().optional(),
			aa_color: z.string().optional(),
			shade_ramp: z.string().optional(),
			step_shift: z.number().int().optional(),
			radius: z.number().optional(),
			fill: z.boolean().optional(),
			crisp: z.boolean().optional().default(true),
		})).optional().default([]),
		snap_to_palette: z.boolean().optional().default(true),
		layer: z.string().optional(),
		frame: z.number().int().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const reg = getRegionOrAllFaces(docId, args.region || 'mapped');
		const srcBuf = await exportCurrentPng(docId, true);
		let paletteRgb = [];
		if (args.snap_to_palette) {
			const pal = await client.rpc('palette.get', { doc_id: docId });
			paletteRgb = pal.entries.filter((e) => e.a > 0).map((e) => ({ r: e.r, g: e.g, b: e.b }));
		}
		const res = projectOnto3D(srcBuf, meta.manifest, reg.faces, {
			...args,
			ramps: meta.ramps,
			palette_rgb: paletteRgb,
		});
		await importPngBuffer(docId, res.pngBuffer, args.layer || 'Base', reg.rects, args.frame || 1);
		return jsonText({
			view: args.view,
			ortho_size: res.ortho_size,
			pixels_written: res.pixels_written,
			faces_hit_count: res.faces_hit.length,
			faces_hit: res.faces_hit.slice(0, 30),
			layer: args.layer || 'Base',
		});
	})
);

server.tool(
	'ase_quantize',
	'Snap all opaque pixels in a region (or entire model) cleanly to the curated crisp sprite palette (or explicit hex array), eliminating airbrush haze while preserving pupils and eye glints',
	{
		doc_id: z.string().optional(),
		region: z.any().optional(),
		colors: z.array(z.string()).optional(),
		preserve_high_contrast: z.boolean().optional().default(true),
		layer: z.string().optional(),
		frame: z.number().int().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const reg = meta?.manifest ? getRegionOrAllFaces(docId, args.region || 'mapped') : { faces: null, rects: null };
		let paletteRgb;
		if (args.colors && args.colors.length > 0) {
			paletteRgb = args.colors.map((h) => hexToRgb(h));
		} else {
			const pal = await client.rpc('palette.get', { doc_id: docId });
			paletteRgb = pal.entries.filter((e) => e.a > 0).map((e) => ({ r: e.r, g: e.g, b: e.b }));
		}
		if (!paletteRgb.length) throw new Error('Sprite palette is empty — pass explicit colors or run ase_palette_ramp first.');
		const srcBuf = await exportCurrentPng(docId, true);
		const outBuf = quantizeToPalette(srcBuf, paletteRgb, reg.faces, {
			preserve_high_contrast: args.preserve_high_contrast,
		});
		await importPngBuffer(docId, outBuf, args.layer || 'Base', reg.rects, args.frame || 1);
		return jsonText({ palette_colors: paletteRgb.length, layer: args.layer || 'Base', faces_quantized: reg.faces?.length ?? null });
	})
);

server.tool(
	'ase_bake_3d_shading',
	'Evaluate true 3D directional lighting, sky/ground hemisphere, and inter-cube crevice AO (palette_step_ao shifts discreetly inside named ramps with zero airbrush fog; painterly_glaze adjusts OKLCH smoothly)',
	{
		doc_id: z.string().optional(),
		region: z.any().optional(),
		mode: z.enum(['palette_step_ao', 'painterly_glaze', 'ramp_step', 'overlay_layer']).optional().default('palette_step_ao'),
		crevice_only: z.boolean().optional().default(false),
		layer: z.string().optional(),
		target_layer: z.string().optional().default('3D_AO_Shading'),
		light_dir: z.array(z.number()).length(3).optional(),
		light_strength: z.number().optional().default(0.10),
		ao_strength: z.number().optional().default(0.24),
		ao_distance: z.number().optional().default(5.5),
		ao_rays: z.number().int().optional().default(10),
		shadow_tint: z.string().optional(),
		highlight_tint: z.string().optional(),
		bevel_highlight: z.number().optional().default(0.0),
		edge_darken: z.number().optional().default(0.0),
		center_dome: z.number().optional().default(0.0),
		ground_shadow: z.number().optional().default(0.04),
		dither: z.enum(['none', 'bayer2x2', 'bayer4x4', 'bayer8x8']).optional().default('none'),
		dither_strength: z.number().optional().default(0.0),
		ramp_shift_strength: z.number().optional().default(1.0),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const reg = getRegionOrAllFaces(docId, args.region);
		const srcBuf = await exportCurrentPng(docId, true);
		const outBuf = bake3DShading(srcBuf, meta.manifest, reg.faces, {
			...args,
			ramps: meta.ramps,
		});
		if (args.mode === 'overlay_layer') {
			const layers = await client.rpc('layer.list', { doc_id: docId });
			if (!layers.some((l) => l.name === args.target_layer)) {
				await client.rpc('layer.manage', {
					doc_id: docId,
					action: 'create',
					name: args.target_layer,
					blend_mode: 'NORMAL',
					opacity: 210,
				});
			}
			await importPngBuffer(docId, outBuf, args.target_layer, reg.rects, 1);
			return jsonText({ mode: 'overlay_layer', layer: args.target_layer, faces_shaded: reg.faces.length });
		}
		await importPngBuffer(docId, outBuf, args.layer || 'Base', reg.rects, 1);
		return jsonText({ mode: args.mode, layer: args.layer || 'Base', faces_shaded: reg.faces.length });
	})
);

server.tool(
	'ase_pattern',
	'Apply 3D-projected crisp pixel-art or painterly patterns (world_countershade, crisp_scale_weave, crisp_fur_weave, scalloped_arches, crisp_rosettes, plus painterly & legacy modes) strictly inside a UV region',
	{
		doc_id: z.string().optional(),
		pattern: z.enum([
			'world_countershade', 'crisp_scale_weave', 'crisp_fur_weave', 'scalloped_arches', 'crisp_rosettes',
			'tactile_hide', 'drip_countershade', 'pebble_spots', 'painterly_rosettes',
			'painterly_fur', 'layered_feathers', 'dorsal_chevrons', 'skin_folds',
			'organic_countershade', 'dappled_flank', 'longitudinal_gradient', 'subtle_weave',
			'hip_saddle', 'scales', 'feathers', 'fur', 'stripes', 'spots', 'rosettes',
			'countershade', 'mottle', 'pixel_clusters', 'wood_grain', 'stone_cracks', 'metal_brushed',
		]),
		region: z.any().optional(),
		layer: z.string().optional(),
		color: z.string().optional(),
		secondary_color: z.string().optional(),
		stripe_color: z.string().optional(),
		colors: z.array(z.string()).optional(),
		scale: z.number().optional().default(1.0),
		strength: z.number().optional().default(0.65),
		seed: z.number().optional().default(42),
		axis: z.enum(['x', 'y', 'z', 'auto']).optional().default('auto'),
		reverse: z.boolean().optional().default(false),
		noise: z.number().optional(),
		split: z.number().optional(),
		softness: z.number().optional(),
		threshold: z.number().optional(),
		drip_depth: z.number().optional(),
		arch_count: z.number().optional(),
		arch_height: z.number().optional(),
		spot_colors: z.array(z.string()).optional(),
		shade_aware: z.boolean().optional().default(true),
		band_center: z.number().optional(),
		band_width: z.number().optional(),
		include_rest: z.boolean().optional().default(false),
		fringe_bottom: z.boolean().optional().default(false),
		as_glaze_layer: z.boolean().optional().default(false),
		dither: z.enum(['none', 'bayer2x2', 'bayer4x4', 'bayer8x8']).optional().default('none'),
		fill_empty: z.boolean().optional().default(true),
		snap_to_palette: z.boolean().optional().default(false),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const reg = getRegionOrAllFaces(docId, args.region);
		let srcBuf;
		if (args.as_glaze_layer) {
			const blank = new PNG({ width: meta.manifest.texture_width, height: meta.manifest.texture_height });
			blank.data.fill(0);
			srcBuf = PNG.sync.write(blank);
		} else {
			srcBuf = await exportCurrentPng(docId, true);
		}
		let paletteRgb = [];
		if (args.snap_to_palette) {
			const pal = await client.rpc('palette.get', { doc_id: docId });
			paletteRgb = pal.entries.filter((e) => e.a > 0).map((e) => ({ r: e.r, g: e.g, b: e.b }));
		}
		const outBuf = generatePatternOverlay(srcBuf, meta.manifest, reg.faces, {
			...args,
			palette_rgb: paletteRgb,
		});
		await importPngBuffer(docId, outBuf, args.layer || 'Base', reg.rects, 1);
		return jsonText({ pattern: args.pattern, faces_affected: reg.faces.length, layer: args.layer || 'Base', as_glaze_layer: args.as_glaze_layer });
	})
);

server.tool(
	'ase_outline',
	'Apply crisp pixel-art Outline (solid), Selective Outline (selective; color_edges avoids boxing UV faces), or restrained Manual AA (manual_aa)',
	{
		doc_id: z.string().optional(),
		mode: z.enum(['selective', 'solid', 'manual_aa']).optional().default('selective'),
		place: z.enum(['inside', 'outside', 'color_edges']).optional().default('color_edges'),
		color: z.string().optional().default('#1b1a24'),
		darkness: z.number().optional().default(0.45),
		edge_threshold: z.number().optional().default(45),
		threshold: z.number().optional().default(42),
		strength: z.number().optional().default(0.36),
		eight_connected: z.boolean().optional().default(false),
		region: z.any().optional(),
		layer: z.string().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		if (args.mode === 'manual_aa') {
			const reg = getRegionOrAllFaces(docId, args.region);
			const srcBuf = await exportCurrentPng(docId, true);
			const outBuf = applyManualAA(srcBuf, reg.faces, {
				threshold: args.threshold,
				strength: args.strength,
			});
			await importPngBuffer(docId, outBuf, args.layer || 'Base', reg.rects, 1);
			return jsonText({ mode: 'manual_aa', faces_processed: reg.faces.length, layer: args.layer || 'Base' });
		}
		const reg = getEffectiveRegion(docId, args.region);
		if (args.mode === 'solid') {
			return jsonText(await client.rpc('filter.apply', {
				doc_id: docId,
				filter: 'outline',
				layer: args.layer,
				rects: reg.rects,
				params: { color: args.color, place: args.place === 'color_edges' ? 'inside' : args.place },
			}));
		}
		const srcBuf = await exportCurrentPng(docId, true);
		const outBuf = applySelectiveOutline(srcBuf, reg.mask || null, {
			place: args.place,
			darkness: args.darkness,
			edge_threshold: args.edge_threshold,
			eight_connected: args.eight_connected,
		});
		await importPngBuffer(docId, outBuf, args.layer || 'Base', reg.rects, 1);
		return jsonText({ mode: 'selective', place: args.place, layer: args.layer || 'Base' });
	})
);

server.tool(
	'ase_filter',
	'Apply native Aseprite image filters (hue_saturation, brightness_contrast, invert, despeckle, replace_color, convolution) strictly masked to a UV region',
	{
		doc_id: z.string().optional(),
		filter: z.enum(['hue_saturation', 'brightness_contrast', 'invert', 'despeckle', 'replace_color', 'convolution']),
		params: z.record(z.any()).optional().default({}),
		region: z.any().optional(),
		layer: z.string().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const reg = getEffectiveRegion(docId, args.region);
		return jsonText(await client.rpc('filter.apply', {
			doc_id: docId,
			filter: args.filter,
			params: args.params,
			rects: reg.rects,
			layer: args.layer,
		}));
	})
);

server.tool(
	'ase_style_apply',
	'Apply a cohesive multi-style pixel-art shading & finish preset (naturalist_voxel, minecraft_jappa, vanilla_classic, painterly_pixel, cel_outline, retro_16bit, stylized_hd) to the model or locked region',
	{
		doc_id: z.string().optional(),
		style: z.enum(['naturalist_voxel', 'minecraft_jappa', 'vanilla_classic', 'painterly_pixel', 'cel_outline', 'retro_16bit', 'stylized_hd']),
		region: z.any().optional(),
		layer: z.string().optional(),
		light_dir: z.array(z.number()).length(3).optional(),
		seed: z.number().optional().default(42),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		const meta = docMeta.get(docId);
		const profile = STYLE_PROFILES[args.style];
		const reg = getRegionOrAllFaces(docId, args.region);
		let buf = await exportCurrentPng(docId, true);

		if (profile.noise_amount > 0.01) {
			const surfacePattern = profile.surface_pattern || 'subtle_weave';
			const useSnap = profile.shading_mode !== 'painterly_glaze';
			let paletteRgb = [];
			if (useSnap) {
				const pal = await client.rpc('palette.get', { doc_id: docId });
				paletteRgb = pal.entries.filter((e) => e.a > 0).map((e) => ({ r: e.r, g: e.g, b: e.b }));
			}
			buf = generatePatternOverlay(buf, meta.manifest, reg.faces, {
				pattern: surfacePattern,
				scale: 0.95,
				strength: profile.noise_amount,
				seed: args.seed,
				snap_to_palette: useSnap && paletteRgb.length > 1,
				palette_rgb: paletteRgb,
				preserve_alpha: true,
			});
		}

		buf = bake3DShading(buf, meta.manifest, reg.faces, {
			mode: profile.shading_mode || 'painterly_glaze',
			ramps: meta.ramps,
			light_dir: args.light_dir,
			light_strength: profile.light_strength ?? 0.10,
			ao_strength: profile.ao_strength,
			bevel_highlight: profile.bevel_highlight,
			center_dome: profile.center_dome ?? 0,
			dither: profile.dither,
			dither_strength: profile.dither_strength,
			ramp_shift_strength: 1.0,
		});

		if (profile.outline) {
			buf = applySelectiveOutline(buf, reg.mask, profile.outline);
		}

		await importPngBuffer(docId, buf, args.layer || 'Base', reg.rects, 1);
		return jsonText({ style: args.style, description: profile.description, faces_styled: reg.faces.length });
	})
);

server.tool(
	'ase_read_pixels',
	'Read exact pixel hex grid and color histogram from a rectangle, layer, or UV face',
	{
		doc_id: z.string().optional(),
		face: z.string().optional(),
		x: z.number().int().optional(),
		y: z.number().int().optional(),
		w: z.number().int().optional(),
		h: z.number().int().optional(),
		layer: z.string().optional(),
		frame: z.number().int().optional(),
	},
	safeTool(async (args) => {
		const docId = await resolveDocId(args.doc_id);
		let x = args.x, y = args.y, w = args.w, h = args.h;
		if (args.face) {
			const reg = getRegionOrAllFaces(docId, `face:${args.face}`);
			if (!reg.faces.length) throw new Error(`Face "${args.face}" not found`);
			({ x, y, w, h } = reg.faces[0].rect);
		}
		return jsonText(await client.rpc('paint.read_pixels', {
			doc_id: docId,
			x, y, w, h,
			layer: args.layer,
			frame: args.frame,
		}));
	})
);

server.tool(
	'ase_open_gui',
	'Launch the compiled Aseprite GUI editor with the current .aseprite file so the user can view or touch up layers/slices interactively',
	{ doc_id: z.string().optional(), path: z.string().optional() },
	safeTool(async (args) => {
		let filePath = args.path;
		if (!filePath) {
			const docs = await client.rpc('doc.list');
			const active = docs.find((d) => (args.doc_id ? d.doc_id === args.doc_id : d.active));
			filePath = active?.path;
		}
		return jsonText(client.openInGui(filePath));
	})
);

const transport = new StdioServerTransport();
await server.connect(transport);

const shutdown = async () => {
	await client.close();
	try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
	process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.stdin.on('close', shutdown);
