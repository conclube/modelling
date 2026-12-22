import { PNG } from 'pngjs';
import { sampleFaceWorldPos } from './bbmodel_uv.mjs';
import { clampByte, findNearestColorIndex, hexToRgb, rgbToOklch } from './palette_engine.mjs';
import { drawText, fillRect, makePng, setPx, strokeRect } from './region_render.mjs';

function dot3(a, b) {
	return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function hashStr(str) {
	let h = 2166136261;
	for (let i = 0; i < str.length; i++) {
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

function cubeTintColor(cubeName) {
	const h = hashStr(cubeName || 'cube');
	const hue = (h % 360) * (Math.PI / 180);
	const base = 135 + ((h >> 8) % 55);
	const amp = 52;
	return [
		clampByte(base + amp * Math.cos(hue)),
		clampByte(base + amp * Math.cos(hue + 2.094)),
		clampByte(base + amp * Math.cos(hue + 4.188)),
	];
}

function getCamDir(view) {
	switch (view) {
		case 'side_right': return [1, 0, 0];
		case 'side_left': return [-1, 0, 0];
		case 'top': return [0, 1, 0];
		case 'bottom': return [0, -1, 0];
		case 'front': return [0, 0, -1];
		case 'back': return [0, 0, 1];
		default: throw new Error(`Unknown ortho view: "${view}"`);
	}
}

/**
 * Computes exact Blockbench-aligned orthographic world-to-pixel framing.
 * Matches Blockbench turnaround conventions:
 *   side_right (+X): head (-Z) on RIGHT, tail (+Z) on LEFT, +Y UP
 *   top        (+Y): head (-Z) at TOP, +X on RIGHT
 *   front      (-Z): model's left (+X) on LEFT, +Y UP
 *   bottom     (-Y): tail (+Z) at TOP, +X on RIGHT
 */
export function getOrthoViewFrame(view, faces, scale = 1) {
	let minX = Infinity, minY = Infinity, minZ = Infinity;
	let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
	for (const f of faces) {
		for (const p of Object.values(f.corners_world)) {
			if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
			if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
			if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
		}
	}
	if (!Number.isFinite(minX)) {
		minX = minY = minZ = 0;
		maxX = maxY = maxZ = 16;
	}
	const ppm = Math.max(1, Array.isArray(scale) ? Number(scale[0]) || 1 : Number(scale) || 1);
	const bounds = { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
	const camDir = getCamDir(view);

	let spanU, spanV, worldToOrtho;
	switch (view) {
		case 'side_right':
			spanU = maxZ - minZ;
			spanV = maxY - minY;
			worldToOrtho = (wx, wy, wz) => ({ ox: (maxZ - wz) * ppm, oy: (maxY - wy) * ppm, depth: wx });
			break;
		case 'side_left':
			spanU = maxZ - minZ;
			spanV = maxY - minY;
			worldToOrtho = (wx, wy, wz) => ({ ox: (wz - minZ) * ppm, oy: (maxY - wy) * ppm, depth: -wx });
			break;
		case 'top':
			spanU = maxX - minX;
			spanV = maxZ - minZ;
			worldToOrtho = (wx, wy, wz) => ({ ox: (wx - minX) * ppm, oy: (wz - minZ) * ppm, depth: wy });
			break;
		case 'bottom':
			spanU = maxX - minX;
			spanV = maxZ - minZ;
			worldToOrtho = (wx, wy, wz) => ({ ox: (wx - minX) * ppm, oy: (maxZ - wz) * ppm, depth: -wy });
			break;
		case 'front':
			spanU = maxX - minX;
			spanV = maxY - minY;
			worldToOrtho = (wx, wy, wz) => ({ ox: (maxX - wx) * ppm, oy: (maxY - wy) * ppm, depth: -wz });
			break;
		case 'back':
			spanU = maxX - minX;
			spanV = maxY - minY;
			worldToOrtho = (wx, wy, wz) => ({ ox: (wx - minX) * ppm, oy: (maxY - wy) * ppm, depth: wz });
			break;
		default:
			throw new Error(`Unknown ortho view: "${view}"`);
	}

	const width = Math.max(1, Math.ceil(spanU * ppm));
	const height = Math.max(1, Math.ceil(spanV * ppm));
	return { view, camDir, width, height, ppm, bounds, worldToOrtho };
}

function buildDepthBuffer(faces, frame, camDir, normalMin) {
	const { width, height, worldToOrtho } = frame;
	const depthBuf = new Float32Array(width * height).fill(-Infinity);
	for (const face of faces) {
		if (dot3(face.world_normal, camDir) <= normalMin) continue;
		for (let ly = 0; ly < face.rect.h; ly++) {
			for (let lx = 0; lx < face.rect.w; lx++) {
				const pW = sampleFaceWorldPos(face, lx, ly);
				const { ox, oy, depth } = worldToOrtho(pW[0], pW[1], pW[2]);
				const ix = Math.floor(ox);
				const iy = Math.floor(oy);
				if (ix >= 0 && ix < width && iy >= 0 && iy < height) {
					const idx = iy * width + ix;
					if (depth > depthBuf[idx]) depthBuf[idx] = depth;
				}
			}
		}
	}
	return depthBuf;
}

function rasterizeOrthoView(src, frame, faces, mode, normalMin) {
	const { width, height, camDir, worldToOrtho } = frame;
	const depthBuf = new Float32Array(width * height).fill(-Infinity);
	const colorBuf = new Uint8Array(width * height * 4);
	const cubeIdxBuf = new Int32Array(width * height).fill(-1);
	const cubeList = [];
	const cubeIdMap = new Map();
	const cubeBoxes = new Map();

	const getCubeId = (name) => {
		if (!cubeIdMap.has(name)) {
			cubeIdMap.set(name, cubeList.length);
			cubeList.push(name);
		}
		return cubeIdMap.get(name);
	};

	const splatOffsets = [[0, 0], [0.45, 0], [0, 0.45], [0.45, 0.45]];

	for (const face of faces) {
		if (dot3(face.world_normal, camDir) <= normalMin) continue;
		const cid = getCubeId(face.cube);
		const tint = cubeTintColor(face.cube);

		for (let ly = 0; ly < face.rect.h; ly++) {
			for (let lx = 0; lx < face.rect.w; lx++) {
				const sx = face.rect.x + lx;
				const sy = face.rect.y + ly;
				let r = tint[0], g = tint[1], b = tint[2], a = 255;
				if (mode === 'textured') {
					if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) continue;
					const so = (sy * src.width + sx) * 4;
					r = src.data[so];
					g = src.data[so + 1];
					b = src.data[so + 2];
					a = src.data[so + 3];
					if (a === 0) continue;
				}
				const pW = sampleFaceWorldPos(face, lx, ly);
				const { ox, oy, depth } = worldToOrtho(pW[0], pW[1], pW[2]);
				const baseX = Math.floor(ox);
				const baseY = Math.floor(oy);
				if (baseX >= 0 && baseX < width && baseY >= 0 && baseY < height) {
					let box = cubeBoxes.get(face.cube);
					if (!box) {
						box = { cube: face.cube, minX: baseX, minY: baseY, maxX: baseX, maxY: baseY };
						cubeBoxes.set(face.cube, box);
					} else {
						if (baseX < box.minX) box.minX = baseX;
						if (baseX > box.maxX) box.maxX = baseX;
						if (baseY < box.minY) box.minY = baseY;
						if (baseY > box.maxY) box.maxY = baseY;
					}
				}
				// 2x2 sub-texel splat prevents pinholes on angled/rotated faces
				for (const [dx, dy] of splatOffsets) {
					const ix = Math.floor(ox + dx - 0.22);
					const iy = Math.floor(oy + dy - 0.22);
					if (ix < 0 || iy < 0 || ix >= width || iy >= height) continue;
					const idx = iy * width + ix;
					if (depth >= depthBuf[idx]) {
						depthBuf[idx] = depth;
						cubeIdxBuf[idx] = cid;
						const o = idx * 4;
						colorBuf[o] = r;
						colorBuf[o + 1] = g;
						colorBuf[o + 2] = b;
						colorBuf[o + 3] = a;
					}
				}
			}
		}
	}

	const boxes = [...cubeBoxes.values()].map((b) => ({
		cube: b.cube,
		x: b.minX,
		y: b.minY,
		w: b.maxX - b.minX + 1,
		h: b.maxY - b.minY + 1,
	}));

	return { colorBuf, cubeIdxBuf, cubeList, boxes };
}

/**
 * Renders orthographic 3D blueprint / textured contact sheet showing joined cubes
 * as ONE unified 3D creature with rulers and cube seam overlays.
 */
export function renderOrthoSheet(srcPngBuffer, manifest, regionFaces, options = {}) {
	const src = PNG.sync.read(srcPngBuffer);
	const views = options.views || ['side_right', 'top', 'front', 'bottom'];
	const modeOpt = options.mode || 'textured'; // 'textured' | 'blueprint' | 'both'
	const normalMin = options.normal_min ?? 0.35;
	const showSeams = options.show_seams !== false;
	const frameFaces = options.fit_region ? regionFaces : manifest.faces;

	const panels = [];
	const viewsMeta = [];
	for (const v of views) {
		const frame = getOrthoViewFrame(v, frameFaces, manifest.scale);
		const renderModes = modeOpt === 'both' ? ['blueprint', 'textured'] : [modeOpt];
		for (const rm of renderModes) {
			const ras = rasterizeOrthoView(src, frame, regionFaces, rm, normalMin);
			panels.push({ view: v, mode: rm, frame, ras });
			if (rm === renderModes[0]) {
				viewsMeta.push({
					view: v,
					ortho_size: [frame.width, frame.height],
					ppm: frame.ppm,
					cube_boxes: ras.boxes,
				});
			}
		}
	}

	const cols = Math.min(2, panels.length);
	const rows = Math.ceil(panels.length / cols);
	const cellW = options.cell_width || 480;
	const cellH = options.cell_height || 360;
	const pad = 12;
	const headerH = 26;
	const rulerPad = 24;

	const outW = cols * cellW + (cols + 1) * pad;
	const outH = rows * cellH + (rows + 1) * pad + 28;
	const out = makePng(outW, outH, [16, 19, 25, 255]);
	drawText(out, `${manifest.model_name || 'MODEL'} 3D ORTHO (${modeOpt})`, pad, 9, [235, 242, 255, 255], 2);

	panels.forEach((p, idx) => {
		const ci = idx % cols;
		const ri = Math.floor(idx / cols);
		const cx = pad + ci * (cellW + pad);
		const cy = 28 + pad + ri * (cellH + pad);
		fillRect(out, cx, cy, cellW, cellH, 24, 28, 37, 255);
		strokeRect(out, cx, cy, cellW, cellH, 76, 92, 118, 220, 2);
		fillRect(out, cx + 2, cy + 2, cellW - 4, headerH - 2, 18, 22, 30, 255);
		drawText(out, `${p.view} [${p.mode}] ${p.frame.width}X${p.frame.height}`, cx + 8, cy + 9, [232, 240, 252, 255], 1);

		const availW = cellW - rulerPad - 18;
		const availH = cellH - headerH - rulerPad - 18;
		const sc = Math.max(1, Math.min(18, Math.floor(Math.min(availW / p.frame.width, availH / p.frame.height))));
		const dw = p.frame.width * sc;
		const dh = p.frame.height * sc;
		const ox = cx + rulerPad + Math.floor((availW - dw) / 2);
		const oy = cy + headerH + rulerPad + Math.floor((availH - dh) / 2);

		// Draw subtle dark backing grid
		for (let y = 0; y < p.frame.height; y++) {
			for (let x = 0; x < p.frame.width; x++) {
				const ck = ((x >> 1) + (y >> 1)) & 1;
				fillRect(out, ox + x * sc, oy + y * sc, sc, sc, ck ? 34 : 28, ck ? 38 : 32, ck ? 48 : 40, 255);
				const idxP = y * p.frame.width + x;
				const o = idxP * 4;
				const a = p.ras.colorBuf[o + 3];
				if (a > 0) {
					fillRect(out, ox + x * sc, oy + y * sc, sc, sc, p.ras.colorBuf[o], p.ras.colorBuf[o + 1], p.ras.colorBuf[o + 2], a);
				}
			}
		}

		// Draw crisp 1px cube-boundary seam overlay!
		if (showSeams) {
			const { width, height } = p.frame;
			const cb = p.ras.cubeIdxBuf;
			const seamAlpha = p.mode === 'blueprint' ? 210 : 95;
			for (let y = 0; y < height; y++) {
				for (let x = 0; x < width; x++) {
					const c = cb[y * width + x];
					if (c === -1) continue;
					if (x + 1 < width && cb[y * width + x + 1] !== c) {
						fillRect(out, ox + (x + 1) * sc - 1, oy + y * sc, 1, sc, 255, 255, 255, seamAlpha);
					}
					if (y + 1 < height && cb[(y + 1) * width + x] !== c) {
						fillRect(out, ox + x * sc, oy + (y + 1) * sc - 1, sc, 1, 255, 255, 255, seamAlpha);
					}
				}
			}
		}

		// Ruler ticks every 4 or 8 px
		const step = Math.max(p.frame.width, p.frame.height) > 64 ? 8 : 4;
		for (let x = 0; x < p.frame.width; x += step) {
			drawText(out, String(x), ox + x * sc, oy - 9, [160, 178, 204, 255], 1);
		}
		for (let y = 0; y < p.frame.height; y += step) {
			drawText(out, String(y), ox - 15, oy + y * sc, [160, 178, 204, 255], 1);
		}
		strokeRect(out, ox, oy, dw, dh, 100, 120, 148, 170, 1);
	});

	return { pngBuffer: PNG.sync.write(out), views_meta: viewsMeta };
}

function buildNamedRampRgbMap(ramps) {
	const map = new Map();
	if (!ramps || typeof ramps !== 'object') return map;
	for (const [name, info] of Object.entries(ramps)) {
		const list = (info.colors || info).map((hex) => hexToRgb(hex));
		if (list.length >= 2) map.set(name, list);
	}
	return map;
}

function stepShiftInRamps(rgb, stepDelta, rampMap) {
	let bestRamp = null, bestIdx = 0, bestDist = Infinity;
	for (const cols of rampMap.values()) {
		const hit = findNearestColorIndex(rgb, cols);
		if (hit.dist < bestDist) {
			bestDist = hit.dist;
			bestRamp = cols;
			bestIdx = hit.index;
		}
	}
	if (!bestRamp) return rgb;
	const target = Math.max(0, Math.min(bestRamp.length - 1, bestIdx + stepDelta));
	return bestRamp[target];
}

function sampleShadeAwareRamp(underRgb, rampCols) {
	const ok = rgbToOklch(underRgb.r, underRgb.g, underRgb.b);
	const t = Math.max(0, Math.min(1, (ok.L - 0.18) / 0.68));
	const idx = Math.min(rampCols.length - 1, Math.max(0, Math.round(t * (rampCols.length - 1))));
	return rampCols[idx];
}

function distToSeg(px, py, a, b) {
	const dx = b.x - a.x, dy = b.y - a.y;
	const l2 = dx * dx + dy * dy;
	if (l2 < 1e-6) return Math.hypot(px - a.x, py - a.y);
	const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2));
	return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}

function sampleCurvePts(pts) {
	if (pts.length <= 2) return pts;
	const out = [];
	const steps = 20;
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
}

/**
 * Evaluates a crisp 3D-space vector motif onto an orthographic pixel (ix, iy).
 * Returns null or directive: { kind: 'color'|'shade'|'step', ... }
 */
function evalStrokeAtPixel(st, ix, iy) {
	const px = ix + 0.5;
	const py = iy + 0.5;
	const rad = st.radius ?? 0.65;
	const crisp = st.crisp !== false;

	if (st.kind === 'spot') {
		const c = st.points[0];
		const d = Math.hypot(px - (c.x + 0.5), py - (c.y + 0.5));
		if (d <= rad) return { role: 'main', st };
		if (!crisp && st.aa_color && d <= rad + 0.65) return { role: 'aa', st };
		return null;
	}
	if (st.kind === 'ellipse') {
		const p0 = st.points[0];
		const p1 = st.points[1] || { x: p0.x + rad * 2, y: p0.y + rad * 2 };
		const cx = (p0.x + p1.x) * 0.5 + 0.5, cy = (p0.y + p1.y) * 0.5 + 0.5;
		const rx = Math.max(0.4, Math.abs(p1.x - p0.x) * 0.5);
		const ry = Math.max(0.4, Math.abs(p1.y - p0.y) * 0.5);
		const nd = Math.hypot((px - cx) / rx, (py - cy) / ry);
		if (st.fill) {
			if (nd <= 1.0) return { role: 'main', st };
			if (st.aa_color && nd <= 1.0 + 0.7 / Math.min(rx, ry)) return { role: 'aa', st };
		} else {
			const edgeD = Math.abs(nd - 1.0) * Math.min(rx, ry);
			if (edgeD <= rad) return { role: 'main', st };
		}
		return null;
	}
	if (st.kind === 'crescent') {
		const c = st.center || st.points[0];
		const rx = Math.max(0.5, st.rx ?? 4);
		const ry = Math.max(0.5, st.ry ?? 5);
		const cx = c.x + 0.5, cy = c.y + 0.5;
		const ndOut = Math.hypot((px - cx) / rx, (py - cy) / ry);
		if (ndOut > 1.02) return null;
		const io = st.inner_offset || { dx: 0, dy: 1.5 };
		const isc = st.inner_scale ?? 0.78;
		const icx = cx + (io.dx ?? 0), icy = cy + (io.dy ?? 0);
		const ndIn = Math.hypot((px - icx) / Math.max(0.3, rx * isc), (py - icy) / Math.max(0.3, ry * isc));
		if (ndIn >= 1.0) return { role: 'main', st };
		if (st.inner_color) return { role: 'inner', st };
		return null;
	}
	if (st.kind === 'arch') {
		const x0 = Math.min(st.x0, st.x1), x1 = Math.max(st.x0, st.x1);
		if (px < x0 || px > x1 + 1) return null;
		const u = (px - x0) / Math.max(0.5, x1 - x0 + 1); // 0..1
		// Pointed gothic/scalloped arch curve
		const shape = Math.pow(Math.sin(Math.max(0, Math.min(1, u)) * Math.PI), 0.78);
		const yCurve = st.y_base + (st.y_peak - st.y_base) * shape;
		const thick = st.thickness ?? 1.2;
		const goingUp = st.y_peak < st.y_base;
		if (st.fill) {
			if (goingUp ? (py >= yCurve && py <= st.y_base + 0.6) : (py <= yCurve && py >= st.y_base - 0.6)) {
				return { role: 'main', st };
			}
		} else {
			if (Math.abs(py - yCurve) <= thick * 0.55) return { role: 'main', st };
			if (st.inner_color && (goingUp ? (py > yCurve + thick * 0.55 && py <= st.y_base) : (py < yCurve - thick * 0.55 && py >= st.y_base))) {
				return { role: 'inner', st };
			}
		}
		return null;
	}
	if (st.kind === 'rosette') {
		const c = st.center || st.points[0];
		const cx = c.x + 0.5, cy = c.y + 0.5;
		const rx = Math.max(0.8, st.rx ?? 1.6);
		const ry = Math.max(0.8, st.ry ?? 1.6);
		const dx = (px - cx) / rx, dy = (py - cy) / ry;
		const nd = Math.hypot(dx, dy);
		if (nd > 1.15) return null;
		const ang = Math.atan2(dy, dx);
		const hasGap = st.gap_angle !== undefined && st.gap_angle !== null;
		const inGap = hasGap && Math.abs(Math.atan2(Math.sin(ang - st.gap_angle), Math.cos(ang - st.gap_angle))) < (st.gap_width ?? 0.55);
		const innerR = st.inner_scale ?? 0.52;
		if (nd >= innerR && nd <= 1.08 && !inGap) return { role: 'main', st };
		if (nd < innerR && st.inner_color) return { role: 'inner', st };
		return null;
	}
	if (st.kind === 'band') {
		const y0 = st.y0 ?? 0;
		const y1 = st.y1 ?? y0 + 1;
		const amp = st.wave_amp ?? 0;
		const freq = st.wave_freq ?? 0.5;
		const wave = amp ? Math.sin(px * freq + (st.phase ?? 0)) * amp : 0;
		if (py >= y0 + wave - 0.1 && py <= y1 + wave + 0.1) return { role: 'main', st };
		return null;
	}
	// polyline / curve
	const pts = st._sampled || st.points || [];
	let minD = Infinity;
	if (pts.length === 1) {
		minD = Math.hypot(px - (pts[0].x + 0.5), py - (pts[0].y + 0.5));
	} else {
		for (let i = 0; i < pts.length - 1; i++) {
			const d = distToSeg(px, py, { x: pts[i].x + 0.5, y: pts[i].y + 0.5 }, { x: pts[i + 1].x + 0.5, y: pts[i + 1].y + 0.5 });
			if (d < minD) minD = d;
		}
	}
	if (minD <= rad) return { role: 'main', st };
	if (st.aa_color && minD <= rad + 0.65) return { role: 'aa', st };
	return null;
}

/**
 * Projects crisp 3D-space pixel-art rows and/or vector graphic motifs directly across
 * joined cubes using backward world-to-ortho sampling (zero UV seam cliffs!).
 */
export function projectOnto3D(srcPngBuffer, manifest, regionFaces, options = {}) {
	const src = PNG.sync.read(srcPngBuffer);
	const w = src.width, h = src.height;
	const out = new PNG({ width: w, height: h });
	src.data.copy(out.data);

	const view = options.view || 'side_right';
	const symmetric = options.symmetric !== false && (view === 'side_right' || view === 'side_left');
	const depthMode = options.depth_mode || 'surface'; // 'surface' | 'all'
	const normalMin = options.normal_min ?? 0.35;
	const depthTol = options.depth_tolerance ?? 0.75;
	const frameFaces = options.fit_region ? regionFaces : manifest.faces;
	const frame = getOrthoViewFrame(view, frameFaces, manifest.scale);
	const rampMap = buildNamedRampRgbMap(options.ramps);
	const paletteRgb = options.palette_rgb || [];
	const snap = options.snap_to_palette !== false && paletteRgb.length > 0;

	// Build depth buffers (separate +X and -X buffers for symmetric side projection!)
	let depthPos = null, depthNeg = null, depthMain = null;
	if (depthMode === 'surface') {
		if (symmetric) {
			depthPos = buildDepthBuffer(frameFaces, frame, [1, 0, 0], normalMin);
			const negFrame = {
				...frame,
				worldToOrtho: (wx, wy, wz) => {
					const r = frame.worldToOrtho(wx, wy, wz);
					return { ox: r.ox, oy: r.oy, depth: -wx };
				},
			};
			depthNeg = buildDepthBuffer(frameFaces, negFrame, [-1, 0, 0], normalMin);
		} else {
			depthMain = buildDepthBuffer(frameFaces, frame, frame.camDir, normalMin);
		}
	}

	const preppedStrokes = (options.strokes || []).map((st) => (
		st.kind === 'curve' && st.points ? { ...st, _sampled: sampleCurvePts(st.points) } : st
	));

	const parseLegend = (spec) => {
		if (!spec || spec === 'skip' || spec === 'none') return null;
		if (spec === 'erase') return { op: 'erase' };
		const low = spec.toLowerCase();
		if (low.startsWith('step_dark:')) return { op: 'step', delta: -Math.max(1, Number(spec.slice(10)) || 1) };
		if (low.startsWith('step_light:')) return { op: 'step', delta: Math.max(1, Number(spec.slice(11)) || 1) };
		if (low.startsWith('shade:')) return { op: 'shade', ramp: spec.slice(6) };
		return { op: 'color', rgb: hexToRgb(spec) };
	};

	const legendMap = {};
	if (options.legend && typeof options.legend === 'object') {
		for (const [k, v] of Object.entries(options.legend)) {
			legendMap[k] = parseLegend(v);
		}
	}
	const rows = options.rows || null;
	const offX = Math.round(options.offset_x || 0);
	const offY = Math.round(options.offset_y || 0);

	const maybeSnap = (rgb) => {
		if (!snap) return rgb;
		const hit = findNearestColorIndex(rgb, paletteRgb);
		return paletteRgb[hit.index];
	};

	let pixelsWritten = 0;
	const facesHit = new Set();

	for (const face of regionFaces) {
		let side = 0;
		if (symmetric) {
			if (dot3(face.world_normal, [1, 0, 0]) > normalMin) side = 1;
			else if (dot3(face.world_normal, [-1, 0, 0]) > normalMin) side = -1;
			else continue;
		} else {
			if (dot3(face.world_normal, frame.camDir) <= normalMin) continue;
		}

		for (let ly = 0; ly < face.rect.h; ly++) {
			for (let lx = 0; lx < face.rect.w; lx++) {
				const px = face.rect.x + lx;
				const py = face.rect.y + ly;
				if (px < 0 || py < 0 || px >= w || py >= h) continue;
				const pW = sampleFaceWorldPos(face, lx, ly);
				const proj = frame.worldToOrtho(pW[0], pW[1], pW[2]);
				const ix = Math.floor(proj.ox);
				const iy = Math.floor(proj.oy);
				if (ix < 0 || iy < 0 || ix >= frame.width || iy >= frame.height) continue;

				if (depthMode === 'surface') {
					const idx = iy * frame.width + ix;
					if (symmetric) {
						const dVal = side === 1 ? pW[0] : -pW[0];
						const ref = side === 1 ? depthPos[idx] : depthNeg[idx];
						if (dVal < ref - depthTol) continue;
					} else {
						if (proj.depth < depthMain[idx] - depthTol) continue;
					}
				}

				const o = (py * w + px) * 4;
				let cur = { r: out.data[o], g: out.data[o + 1], b: out.data[o + 2], a: out.data[o + 3] };
				let touched = false;

				// 1. Project ASCII pixel rows first
				if (rows) {
					const ry = iy - offY;
					const rx = ix - offX;
					if (ry >= 0 && ry < rows.length && rx >= 0 && rx < rows[ry].length) {
						const dir = legendMap[rows[ry][rx]];
						if (dir) {
							touched = true;
							if (dir.op === 'erase') {
								cur = { r: 0, g: 0, b: 0, a: 0 };
							} else if (dir.op === 'step') {
								if (cur.a > 0) {
									const sc = stepShiftInRamps(cur, dir.delta, rampMap);
									cur = { r: sc.r, g: sc.g, b: sc.b, a: cur.a };
								}
							} else if (dir.op === 'shade') {
								const rampCols = rampMap.get(dir.ramp);
								if (rampCols && cur.a > 0) {
									const sc = sampleShadeAwareRamp(cur, rampCols);
									cur = { r: sc.r, g: sc.g, b: sc.b, a: cur.a };
								}
							} else if (dir.op === 'color') {
								const c = dir.rgb;
								if (c.a < 255 && cur.a > 0 && c.a > 0) {
									const sa = c.a / 255;
									const blended = {
										r: clampByte(c.r * sa + cur.r * (1 - sa)),
										g: clampByte(c.g * sa + cur.g * (1 - sa)),
										b: clampByte(c.b * sa + cur.b * (1 - sa)),
									};
									const sn = maybeSnap(blended);
									cur = { r: sn.r, g: sn.g, b: sn.b, a: cur.a };
								} else {
									const sn = maybeSnap(c);
									cur = { r: sn.r, g: sn.g, b: sn.b, a: c.a };
								}
							}
						}
					}
				}

				// 2. Project crisp 3D vector motifs
				for (const st of preppedStrokes) {
					const hit = evalStrokeAtPixel(st, ix, iy);
					if (!hit) continue;
					touched = true;
					if (hit.role === 'main' && st.step_shift !== undefined && st.step_shift !== null) {
						if (cur.a > 0) {
							const sc = stepShiftInRamps(cur, st.step_shift, rampMap);
							cur = { r: sc.r, g: sc.g, b: sc.b, a: cur.a };
						}
					} else if (hit.role === 'main' && st.shade_ramp && rampMap.has(st.shade_ramp)) {
						if (cur.a > 0) {
							const sc = sampleShadeAwareRamp(cur, rampMap.get(st.shade_ramp));
							cur = { r: sc.r, g: sc.g, b: sc.b, a: cur.a };
						}
					} else {
						const hex = hit.role === 'inner' ? st.inner_color : hit.role === 'aa' ? st.aa_color : st.color;
						if (!hex) continue;
						const c = hexToRgb(hex);
						if (c.a === 0) {
							cur = { r: 0, g: 0, b: 0, a: 0 };
						} else if (c.a < 255 && cur.a > 0 && st.crisp === false) {
							const sa = c.a / 255;
							const blended = {
								r: clampByte(c.r * sa + cur.r * (1 - sa)),
								g: clampByte(c.g * sa + cur.g * (1 - sa)),
								b: clampByte(c.b * sa + cur.b * (1 - sa)),
							};
							const sn = maybeSnap(blended);
							cur = { r: sn.r, g: sn.g, b: sn.b, a: cur.a };
						} else {
							const sn = maybeSnap(c);
							cur = { r: sn.r, g: sn.g, b: sn.b, a: 255 };
						}
					}
				}

				if (touched) {
					out.data[o] = cur.r;
					out.data[o + 1] = cur.g;
					out.data[o + 2] = cur.b;
					out.data[o + 3] = cur.a;
					pixelsWritten++;
					facesHit.add(face.id);
				}
			}
		}
	}

	return {
		pngBuffer: PNG.sync.write(out),
		ortho_size: [frame.width, frame.height],
		pixels_written: pixelsWritten,
		faces_hit: [...facesHit],
	};
}

export function classifyMaterialGroup(cubeName, overrides = null) {
	const name = String(cubeName || '');
	if (overrides) {
		for (const [key, val] of Object.entries(overrides)) {
			if (name.toLowerCase() === key.toLowerCase() || new RegExp(key, 'i').test(name)) return val;
		}
	}
	if (/horn/i.test(name)) return 'horn';
	if (/beak/i.test(name)) return 'beak';
	if (/teeth|tooth/i.test(name)) return 'tooth';
	if (/nose/i.test(name)) return 'nose';
	if (/foot|hand|paw|claw/i.test(name)) return 'paw';
	if (/ear/i.test(name)) return 'ear';
	if (/mane/i.test(name)) return 'mane';
	if (/frill/i.test(name)) return 'frill';
	return 'body';
}

/**
 * Automatically audits 3D seam continuity across physically touching exterior cube faces.
 * Separates intentional cross-material seams from unintended same-material cube cliffs.
 */
export function audit3DSeams(srcPngBuffer, manifest, options = {}) {
	const src = PNG.sync.read(srcPngBuffer);
	const maxDist = options.max_dist ?? 1.25;
	const faces = manifest.faces.filter((f) => f.rect.w * f.rect.h >= 4);

	const px = (x, y) => {
		const o = (y * src.width + x) * 4;
		return [src.data[o], src.data[o + 1], src.data[o + 2], src.data[o + 3]];
	};

	const sameRect = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

	// Precompute world sample points & cube AABBs for fast pairing
	const meta = faces.map((f) => {
		let minX = Infinity, minY = Infinity, minZ = Infinity;
		let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
		for (const p of Object.values(f.corners_world)) {
			if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
			if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
			if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
		}
		return { f, mat: classifyMaterialGroup(f.cube, options.material_groups), min: [minX, minY, minZ], max: [maxX, maxY, maxZ], pts: null };
	});

	const getPts = (entry) => {
		if (!entry.pts) {
			const arr = [];
			const { f } = entry;
			for (let ly = 0; ly < f.rect.h; ly++) {
				for (let lx = 0; lx < f.rect.w; lx++) {
					arr.push({ lx, ly, w: sampleFaceWorldPos(f, lx, ly) });
				}
			}
			entry.pts = arr;
		}
		return entry.pts;
	};

	const seams = [];
	const sameMatSeams = [];
	let totalWeighted = 0, totalSamples = 0;
	let sameWeighted = 0, sameSamples = 0;

	for (let i = 0; i < meta.length; i++) {
		const A = meta[i];
		for (let j = i + 1; j < meta.length; j++) {
			const B = meta[j];
			if (A.f.cube_uuid === B.f.cube_uuid) continue;
			if (sameRect(A.f.rect, B.f.rect)) continue;
			if (dot3(A.f.world_normal, B.f.world_normal) <= 0.85) continue;
			// Quick AABB proximity reject
			const dx = Math.max(0, Math.max(A.min[0] - B.max[0], B.min[0] - A.max[0]));
			const dy = Math.max(0, Math.max(A.min[1] - B.max[1], B.min[1] - A.max[1]));
			const dz = Math.max(0, Math.max(A.min[2] - B.max[2], B.min[2] - A.max[2]));
			if (Math.hypot(dx, dy, dz) > maxDist) continue;

			const ptsA = getPts(A);
			const ptsB = getPts(B);
			let sumD = 0, cnt = 0;
			for (const pa of ptsA) {
				let best = null, bestD = maxDist;
				for (const pb of ptsB) {
					const d = Math.hypot(pa.w[0] - pb.w[0], pa.w[1] - pb.w[1], pa.w[2] - pb.w[2]);
					if (d < bestD) { bestD = d; best = pb; }
				}
				if (best) {
					const cA = px(A.f.rect.x + pa.lx, A.f.rect.y + pa.ly);
					const cB = px(B.f.rect.x + best.lx, B.f.rect.y + best.ly);
					if (cA[3] > 0 && cB[3] > 0) {
						sumD += Math.hypot(cA[0] - cB[0], cA[1] - cB[1], cA[2] - cB[2]);
						cnt++;
					}
				}
			}
			if (cnt >= 4) {
				const mean = sumD / cnt;
				const rec = {
					pair: `${A.f.id} <-> ${B.f.id}`,
					material: A.mat === B.mat ? A.mat : `${A.mat}/${B.mat}`,
					samples: cnt,
					delta: Number(mean.toFixed(1)),
				};
				totalWeighted += sumD;
				totalSamples += cnt;
				seams.push(rec);
				if (A.mat === B.mat) {
					sameWeighted += sumD;
					sameSamples += cnt;
					sameMatSeams.push(rec);
				}
			}
		}
	}

	seams.sort((a, b) => b.delta - a.delta);
	sameMatSeams.sort((a, b) => b.delta - a.delta);
	return {
		pair_count: seams.length,
		mean_seam_delta: Number((totalWeighted / Math.max(1, totalSamples)).toFixed(1)),
		worst_seams: seams.slice(0, 8),
		same_material_pair_count: sameMatSeams.length,
		same_material_mean_delta: Number((sameWeighted / Math.max(1, sameSamples)).toFixed(1)),
		worst_same_material_seams: sameMatSeams.slice(0, 8),
	};
}
