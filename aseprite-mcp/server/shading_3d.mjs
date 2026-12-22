import { PNG } from 'pngjs';
import { sampleFaceWorldPos } from './bbmodel_uv.mjs';
import { clampByte, findNearestColorIndex, hexToRgb, rgbToHex, rgbToOklch, oklchToRgb } from './palette_engine.mjs';

const BAYER_2 = [
	[0, 2],
	[3, 1],
];

const BAYER_4 = [
	[0, 8, 2, 10],
	[12, 4, 14, 6],
	[3, 11, 1, 9],
	[15, 7, 13, 5],
];

const BAYER_8 = [
	[0, 32, 8, 40, 2, 34, 10, 42],
	[48, 16, 56, 24, 50, 18, 58, 26],
	[12, 44, 4, 36, 14, 46, 6, 38],
	[60, 28, 52, 20, 62, 30, 54, 22],
	[3, 35, 11, 43, 1, 33, 9, 41],
	[51, 19, 59, 27, 49, 17, 57, 25],
	[15, 47, 7, 39, 13, 45, 5, 37],
	[63, 31, 55, 23, 61, 29, 53, 21],
];

function bayerThreshold(x, y, mode) {
	if (mode === 'bayer2x2') return (BAYER_2[y & 1][x & 1] + 0.5) / 4 - 0.5;
	if (mode === 'bayer4x4') return (BAYER_4[y & 3][x & 3] + 0.5) / 16 - 0.5;
	if (mode === 'bayer8x8') return (BAYER_8[y & 7][x & 7] + 0.5) / 64 - 0.5;
	return 0;
}

function hash3(x, y, z, seed = 0) {
	let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453123;
	return n - Math.floor(n);
}

function valueNoise3D(x, y, z, seed = 0) {
	const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
	const fx = x - ix, fy = y - iy, fz = z - iz;
	const ux = fx * fx * (3 - 2 * fx);
	const uy = fy * fy * (3 - 2 * fy);
	const uz = fz * fz * (3 - 2 * fz);
	const lerp = (a, b, t) => a + (b - a) * t;
	const c000 = hash3(ix, iy, iz, seed);
	const c100 = hash3(ix + 1, iy, iz, seed);
	const c010 = hash3(ix, iy + 1, iz, seed);
	const c110 = hash3(ix + 1, iy + 1, iz, seed);
	const c001 = hash3(ix, iy, iz + 1, seed);
	const c101 = hash3(ix + 1, iy, iz + 1, seed);
	const c011 = hash3(ix, iy + 1, iz + 1, seed);
	const c111 = hash3(ix + 1, iy + 1, iz + 1, seed);
	return lerp(
		lerp(lerp(c000, c100, ux), lerp(c010, c110, ux), uy),
		lerp(lerp(c001, c101, ux), lerp(c011, c111, ux), uy),
		uz
	);
}

function fbm3D(x, y, z, octaves = 3, seed = 0) {
	let val = 0, amp = 0.5, freq = 1, norm = 0;
	for (let i = 0; i < octaves; i++) {
		val += amp * valueNoise3D(x * freq, y * freq, z * freq, seed + i * 17);
		norm += amp;
		amp *= 0.5;
		freq *= 2.03;
	}
	return val / norm;
}

function applyMat4Point(m, p) {
	return [
		m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
		m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
		m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
	];
}

function applyMat4Dir(m, v) {
	return [
		m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
		m[4] * v[0] + m[5] * v[1] + m[6] * v[2],
		m[8] * v[0] + m[9] * v[1] + m[10] * v[2],
	];
}

// Signed distance from a point in cube-local space to an axis-aligned box [from, to]
function sdfBox(p, from, to) {
	const cx = (from[0] + to[0]) * 0.5;
	const cy = (from[1] + to[1]) * 0.5;
	const cz = (from[2] + to[2]) * 0.5;
	const hx = Math.max(0.05, Math.abs(to[0] - from[0]) * 0.5);
	const hy = Math.max(0.05, Math.abs(to[1] - from[1]) * 0.5);
	const hz = Math.max(0.05, Math.abs(to[2] - from[2]) * 0.5);
	const dx = Math.abs(p[0] - cx) - hx;
	const dy = Math.abs(p[1] - cy) - hy;
	const dz = Math.abs(p[2] - cz) - hz;
	const outDist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
	const inDist = Math.min(Math.max(dx, dy, dz), 0);
	return outDist + inDist;
}

// Ray-OBB test using precomputed inverse rigid world matrix of a cube
function rayIntersectsCube(originW, dirW, cubeFull, maxDist) {
	const o = applyMat4Point(cubeFull.inv_world_matrix, originW);
	const d = applyMat4Dir(cubeFull.inv_world_matrix, dirW);
	const f = cubeFull.from, t = cubeFull.to;
	let tmin = 0.05;
	let tmax = maxDist;
	for (let i = 0; i < 3; i++) {
		if (Math.abs(d[i]) < 1e-6) {
			if (o[i] < f[i] || o[i] > t[i]) return false;
		} else {
			let t1 = (f[i] - o[i]) / d[i];
			let t2 = (t[i] - o[i]) / d[i];
			if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
			if (t1 > tmin) tmin = t1;
			if (t2 < tmax) tmax = t2;
			if (tmin > tmax) return false;
		}
	}
	return tmin < tmax && tmin > 0.05;
}

function buildHemisphereDirs(normal, count = 12) {
	// Deterministic Fibonacci hemisphere around normal
	const up = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
	const tx = up[1] * normal[2] - up[2] * normal[1];
	const ty = up[2] * normal[0] - up[0] * normal[2];
	const tz = up[0] * normal[1] - up[1] * normal[0];
	const tl = Math.hypot(tx, ty, tz) || 1;
	const t = [tx / tl, ty / tl, tz / tl];
	const b = [
		normal[1] * t[2] - normal[2] * t[1],
		normal[2] * t[0] - normal[0] * t[2],
		normal[0] * t[1] - normal[1] * t[0],
	];
	const dirs = [];
	const golden = Math.PI * (3 - Math.sqrt(5));
	for (let i = 0; i < count; i++) {
		const y = (i + 0.5) / count; // cosine-ish up bias
		const r = Math.sqrt(Math.max(0, 1 - y * y));
		const phi = golden * i;
		const lx = Math.cos(phi) * r;
		const lz = Math.sin(phi) * r;
		dirs.push([
			t[0] * lx + normal[0] * y + b[0] * lz,
			t[1] * lx + normal[1] * y + b[1] * lz,
			t[2] * lx + normal[2] * y + b[2] * lz,
		]);
	}
	return dirs;
}

function shortestHueDelta(fromDeg, toDeg) {
	let d = ((toDeg - fromDeg + 540) % 360) - 180;
	if (d < -180) d += 360;
	return d;
}

function sampleRampOklch(rampOk, t) {
	const u = Math.max(0, Math.min(1, t));
	if (rampOk.length === 1) return oklchToRgb(rampOk[0].L, rampOk[0].C, rampOk[0].H);
	const scaled = u * (rampOk.length - 1);
	const idx = Math.min(rampOk.length - 2, Math.floor(scaled));
	const f = scaled - idx;
	const a = rampOk[idx];
	const b = rampOk[idx + 1];
	const L = a.L + (b.L - a.L) * f;
	const C = a.C + (b.C - a.C) * f;
	let H;
	if (a.C < 0.006 && b.C >= 0.006) H = b.H;
	else if (b.C < 0.006 && a.C >= 0.006) H = a.H;
	else H = (a.H + shortestHueDelta(a.H, b.H) * f + 360) % 360;
	return oklchToRgb(Math.max(0.04, Math.min(0.98, L)), Math.max(0, C), H);
}

// Computes a continuous 3D dorsal->ventral envelope across an entire joined cube chain
// (zero per-cube localT resets — eliminates vertical cliffs across seams!).
function computeChainEnvelope(regionFaces, axisOpt = 'auto') {
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
	for (const f of regionFaces) {
		for (const p of Object.values(f.corners_world)) {
			if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
			if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
			if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
		}
	}
	if (!Number.isFinite(minX)) return { axis: 2, minA: 0, maxA: 1, getT: () => 0.5 };
	const axis = axisOpt === 'x' ? 0 : axisOpt === 'z' ? 2 : ((maxZ - minZ) >= (maxX - minX) ? 2 : 0);
	const minA = axis === 0 ? minX : minZ;
	const maxA = axis === 0 ? maxX : maxZ;
	const nBins = Math.max(2, Math.ceil(maxA - minA) + 2);
	const yTop = new Float32Array(nBins).fill(-Infinity);
	const yBot = new Float32Array(nBins).fill(Infinity);

	for (const f of regionFaces) {
		for (const p of Object.values(f.corners_world)) {
			const b = Math.max(0, Math.min(nBins - 1, Math.floor(p[axis] - minA)));
			if (p[1] > yTop[b]) yTop[b] = p[1];
			if (p[1] < yBot[b]) yBot[b] = p[1];
		}
		// Sample mid-edges too so long cubes fill every bucket accurately
		const { tl, tr, bl, br } = f.corners_world;
		for (let i = 0; i <= 4; i++) {
			const u = i / 4;
			for (const p of [
				[tl[0] + (tr[0] - tl[0]) * u, tl[1] + (tr[1] - tl[1]) * u, tl[2] + (tr[2] - tl[2]) * u],
				[bl[0] + (br[0] - bl[0]) * u, bl[1] + (br[1] - bl[1]) * u, bl[2] + (br[2] - bl[2]) * u],
			]) {
				const b = Math.max(0, Math.min(nBins - 1, Math.floor(p[axis] - minA)));
				if (p[1] > yTop[b]) yTop[b] = p[1];
				if (p[1] < yBot[b]) yBot[b] = p[1];
			}
		}
	}

	// Fill empty bins by nearest interpolation
	const valid = [];
	for (let i = 0; i < nBins; i++) if (Number.isFinite(yTop[i])) valid.push(i);
	if (valid.length === 0) return { axis, minA, maxA, getT: (wx, wy) => 1 - Math.max(0, Math.min(1, (wy - minY) / Math.max(0.5, maxY - minY))) };
	for (let i = 0; i < nBins; i++) {
		if (!Number.isFinite(yTop[i])) {
			let lo = -1, hi = -1;
			for (const v of valid) { if (v < i) lo = v; if (v > i && hi === -1) hi = v; }
			if (lo === -1) { yTop[i] = yTop[hi]; yBot[i] = yBot[hi]; }
			else if (hi === -1) { yTop[i] = yTop[lo]; yBot[i] = yBot[lo]; }
			else {
				const f = (i - lo) / (hi - lo);
				yTop[i] = yTop[lo] + (yTop[hi] - yTop[lo]) * f;
				yBot[i] = yBot[lo] + (yBot[hi] - yBot[lo]) * f;
			}
		}
	}

	// Smooth twice with [0.25, 0.5, 0.25] so joined neck/torso/tail slopes flow organically
	const smooth = (arr) => {
		const tmp = new Float32Array(arr.length);
		for (let pass = 0; pass < 2; pass++) {
			for (let i = 0; i < arr.length; i++) {
				const l = arr[Math.max(0, i - 1)];
				const c = arr[i];
				const r = arr[Math.min(arr.length - 1, i + 1)];
				tmp[i] = 0.25 * l + 0.5 * c + 0.25 * r;
			}
			arr.set(tmp);
		}
	};
	smooth(yTop);
	smooth(yBot);

	return {
		axis,
		minA,
		maxA,
		spanA: Math.max(0.5, maxA - minA),
		getT: (wx, wy, wz) => {
			const a = axis === 0 ? wx : wz;
			const pos = Math.max(0, Math.min(nBins - 1.001, a - minA));
			const i0 = Math.floor(pos);
			const f = pos - i0;
			const top = yTop[i0] + (yTop[i0 + 1] - yTop[i0]) * f;
			const bot = yBot[i0] + (yBot[i0 + 1] - yBot[i0]) * f;
			return Math.max(0, Math.min(1, (top - wy) / Math.max(0.5, top - bot)));
		},
	};
}

// Deterministic 3D jittered cellular (Voronoi-style) nearest center lookup
function nearestCell3D(x, y, z, cellSize, seed = 42) {
	const inv = 1 / Math.max(0.25, cellSize);
	const gx = x * inv, gy = y * inv, gz = z * inv;
	const ix = Math.floor(gx), iy = Math.floor(gy), iz = Math.floor(gz);
	let bestDist = Infinity;
	let bestId = 0;
	let bestVec = [0, 0, 0];
	for (let dz = -1; dz <= 1; dz++) {
		for (let dy = -1; dy <= 1; dy++) {
			for (let dx = -1; dx <= 1; dx++) {
				const cx = ix + dx, cy = iy + dy, cz = iz + dz;
				const jx = 0.16 + 0.68 * hash3(cx, cy, cz, seed);
				const jy = 0.16 + 0.68 * hash3(cx, cy, cz, seed + 31);
				const jz = 0.16 + 0.68 * hash3(cx, cy, cz, seed + 73);
				const vx = (cx + jx) - gx;
				const vy = (cy + jy) - gy;
				const vz = (cz + jz) - gz;
				const d = Math.hypot(vx, vy, vz);
				if (d < bestDist) {
					bestDist = d;
					bestId = hash3(cx, cy, cz, seed + 137);
					bestVec = [vx, vy, vz];
				}
			}
		}
	}
	return { dist: bestDist * cellSize, normDist: bestDist, id: bestId, vec: bestVec };
}

function normalizeVec(v) {
	const l = Math.hypot(v[0], v[1], v[2]) || 1;
	return [v[0] / l, v[1] / l, v[2] / l];
}

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

/**
 * Evaluates true 3D directional lighting, hemisphere sky/ground shading,
 * inter-cube crevice Ambient Occlusion, and top-edge bevel highlights,
 * then writes either ramp-stepped pixel art or a non-destructive AO layer.
 */
export function bake3DShading(srcPngBuffer, manifest, regionFaces, options = {}) {
	const src = PNG.sync.read(srcPngBuffer);
	const w = src.width, h = src.height;
	const out = new PNG({ width: w, height: h });
	src.data.copy(out.data);

	const mode = options.mode || 'painterly_glaze'; // 'painterly_glaze' | 'ramp_step' | 'overlay_layer'
	const creviceOnly = !!options.crevice_only;
	const lightDir = normalizeVec(options.light_dir || [0.0, 0.88, -0.47]); // symmetric top-front sunlight
	const aoStrength = options.ao_strength ?? 0.24;
	const aoDist = options.ao_distance ?? 5.5;
	const lightStrength = creviceOnly ? 0 : (options.light_strength ?? 0.10);
	const bevelHighlight = options.bevel_highlight ?? 0.0;
	const edgeDarken = options.edge_darken ?? 0.0;
	const centerDomeStrength = options.center_dome ?? 0.0;
	const groundShadowStrength = options.ground_shadow ?? 0.04;
	const dither = options.dither || 'none';
	const ditherStrength = options.dither_strength ?? 0.0;
	const rampShiftStrength = options.ramp_shift_strength ?? 1.0;
	const shadowTint = hexToRgb(options.shadow_tint || '#27222b');
	const highlightTint = hexToRgb(options.highlight_tint || '#f7ebd2');
	const shadowTintOk = rgbToOklch(shadowTint.r, shadowTint.g, shadowTint.b);
	const highlightTintOk = rgbToOklch(highlightTint.r, highlightTint.g, highlightTint.b);
	const hasCustomShadowTint = !!options.shadow_tint;
	const hasCustomHighlightTint = !!options.highlight_tint;
	const raySamples = Math.max(4, Math.min(20, Number(options.ao_rays) || 10));

	const allCubes = manifest.cubes_full || [];
	const cubeByUuid = new Map(allCubes.map((c) => [c.uuid, c]));

	// Build ramp RGB lookup if ramp_step mode is used
	const rampList = [];
	if (options.ramps && typeof options.ramps === 'object') {
		for (const [name, info] of Object.entries(options.ramps)) {
			const cols = (info.colors || info).map((c) => hexToRgb(c));
			if (cols.length >= 2) rampList.push({ name, cols });
		}
	}

	if (mode === 'overlay_layer') {
		out.data.fill(0);
	}

	const modelH = Math.max(1, manifest.bounds.max[1] - manifest.bounds.min[1]);
	const minY = manifest.bounds.min[1];

	for (const face of regionFaces) {
		const selfCube = cubeByUuid.get(face.cube_uuid);
		const n = face.world_normal;
		const ndl = dot(n, lightDir); // -1..1
		const hemi = n[1] * 0.5 + 0.5; // 0 (down) .. 1 (up)
		const rays = buildHemisphereDirs(n, raySamples);

		// Pre-filter candidate occluder cubes close to this face
		const occluders = allCubes.filter((c) => {
			if (c.uuid === face.cube_uuid) return false;
			const dx = c.world_center[0] - face.world_center[0];
			const dy = c.world_center[1] - face.world_center[1];
			const dz = c.world_center[2] - face.world_center[2];
			const cRad = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1], c.to[2] - c.from[2]) * 0.5;
			const fRad = Math.hypot(face.rect.w, face.rect.h) * 0.6;
			return Math.hypot(dx, dy, dz) <= cRad + fRad + aoDist * 1.4;
		});

		for (let ly = 0; ly < face.rect.h; ly++) {
			for (let lx = 0; lx < face.rect.w; lx++) {
				const px = face.rect.x + lx;
				const py = face.rect.y + ly;
				if (px < 0 || py < 0 || px >= w || py >= h) continue;
				const o = (py * w + px) * 4;
				const a = src.data[o + 3];
				if (mode !== 'overlay_layer' && a === 0) continue;

				const pW = sampleFaceWorldPos(face, lx, ly);
				// Offset slightly along face normal to avoid self-intersection
				const originW = [pW[0] + n[0] * 0.12, pW[1] + n[1] * 0.12, pW[2] + n[2] * 0.12];

				// Inter-cube ray AO + proximity crevice darkening
				let occHits = 0;
				let minProx = aoDist;
				for (const occ of occluders) {
					const pl = applyMat4Point(occ.inv_world_matrix, originW);
					const sd = sdfBox(pl, occ.from, occ.to);
					if (sd < minProx) minProx = Math.max(0, sd);
				}
				if (occluders.length > 0 && aoStrength > 0.01) {
					for (const dir of rays) {
						for (const occ of occluders) {
							if (rayIntersectsCube(originW, dir, occ, aoDist)) {
								occHits++;
								break;
							}
						}
					}
				}
				const rayAO = rays.length > 0 ? occHits / rays.length : 0;
				const proxAO = Math.max(0, 1 - minProx / aoDist) * 0.55;
				const combinedAO = Math.min(1, Math.max(rayAO, proxAO * 0.85) * 0.7 + (rayAO + proxAO) * 0.15);

				// Vertical height subtle falloff (ground bounce / shadow near feet)
				const heightNorm = (pW[1] - minY) / modelH;
				const groundShadow = creviceOnly ? 0 : (1 - Math.min(1, heightNorm / 0.30)) * groundShadowStrength;

				// Optional pixel-art edge bevel detection (opt-in for hard materials: stone/metal/wood)
				let bevel = 0;
				if ((bevelHighlight > 0 || edgeDarken > 0) && face.rect.h >= 3 && face.rect.w >= 3) {
					const atTop = ly === 0;
					const atBottom = ly === face.rect.h - 1;
					const atLeft = lx === 0;
					const atRight = lx === face.rect.w - 1;
					if (face.up_axis === '-Y') {
						if (atTop && n[1] > -0.25) bevel += bevelHighlight * 0.75;
						if (atBottom && n[1] < 0.25) bevel -= edgeDarken;
					} else if (face.world_normal_label === 'up' && (atTop || atBottom || atLeft || atRight)) {
						bevel += bevelHighlight * 0.4;
					} else if (face.world_normal_label === 'down' && (atTop || atBottom || atLeft || atRight)) {
						bevel -= edgeDarken * 0.8;
					}
				}
				// Optional pillow dome factor (defaults to 0 to prevent pillow-shading cubes)
				let centerDome = 0;
				if (centerDomeStrength > 0) {
					const fx = (lx + 0.5) / face.rect.w - 0.5;
					const fy = (ly + 0.5) / face.rect.h - 0.5;
					centerDome = (0.25 - (fx * fx + fy * fy)) * centerDomeStrength;
				}

				// In crevice_only mode, only darken true inter-cube overhangs (preserve countershading!)
				let shade;
				if (creviceOnly) {
					shade = combinedAO > 0.15 ? -((combinedAO - 0.15) / 0.85) * aoStrength : 0;
				} else {
					shade =
						(ndl * 0.65 + (hemi - 0.5) * 0.7) * lightStrength -
						combinedAO * aoStrength -
						groundShadow +
						bevel +
						centerDome;
				}

				if (dither !== 'none' && ditherStrength > 0 && Math.abs(shade) > 0.01) {
					shade += bayerThreshold(px, py, dither) * ditherStrength;
				}

				if (mode === 'overlay_layer') {
					if (shade < -0.025) {
						const normS = Math.min(1, (-shade) / Math.max(0.08, aoStrength + lightStrength * 0.6));
						const alpha = Math.min(210, Math.round(normS * Math.min(1, aoStrength * 3.1) * 190));
						out.data[o] = shadowTint.r;
						out.data[o + 1] = shadowTint.g;
						out.data[o + 2] = shadowTint.b;
						out.data[o + 3] = alpha;
					} else if (shade > 0.04) {
						const normH = Math.min(1, shade / Math.max(0.08, lightStrength + 0.12));
						const alpha = Math.min(155, Math.round(normH * Math.min(1, Math.max(0.25, lightStrength * 3.0)) * 150));
						out.data[o] = highlightTint.r;
						out.data[o + 1] = highlightTint.g;
						out.data[o + 2] = highlightTint.b;
						out.data[o + 3] = alpha;
					}
				} else if (mode === 'palette_step_ao') {
					// Crisp F&A stepped AO: shifts occluded pixels down 1–2 discrete ramp steps (ZERO off-palette airbrush haze!)
					const baseRgb = { r: src.data[o], g: src.data[o + 1], b: src.data[o + 2] };
					let result = baseRgb;
					const stepTrigger = combinedAO > 0.20;
					if (creviceOnly && !stepTrigger) {
						out.data[o] = baseRgb.r;
						out.data[o + 1] = baseRgb.g;
						out.data[o + 2] = baseRgb.b;
						out.data[o + 3] = a;
						continue;
					}
					const breakHash = hash3(px, py, 7, 13);
					const jitter = (breakHash - 0.5) * 0.08;
					const effShade = shade + jitter;
					const stepShift = effShade < -0.26 ? -2 : effShade < -0.07 ? -1 : (!creviceOnly && effShade > 0.14 ? 1 : 0);
					if (stepShift !== 0 && rampList.length > 0) {
						let bestRamp = null, bestIdx = 0, bestDist = Infinity;
						for (const r of rampList) {
							const hit = findNearestColorIndex(baseRgb, r.cols);
							if (hit.dist < bestDist) {
								bestDist = hit.dist;
								bestRamp = r;
								bestIdx = hit.index;
							}
						}
						if (bestRamp && bestDist < 120) {
							const targetIdx = Math.max(0, Math.min(bestRamp.cols.length - 1, bestIdx + stepShift));
							result = bestRamp.cols[targetIdx];
						}
					}
					out.data[o] = result.r;
					out.data[o + 1] = result.g;
					out.data[o + 2] = result.b;
					out.data[o + 3] = a;
				} else if (mode === 'painterly_glaze') {
					// Continuous perceptual OKLCH glaze: NEVER collapses or quantizes hand-painted micro-grain!
					const ok = rgbToOklch(src.data[o], src.data[o + 1], src.data[o + 2]);
					if (Math.abs(shade) < 0.004) {
						out.data[o] = src.data[o];
						out.data[o + 1] = src.data[o + 1];
						out.data[o + 2] = src.data[o + 2];
						out.data[o + 3] = a;
					} else if (shade < 0) {
						const absS = Math.min(1, -shade);
						const nL = Math.max(0.08, ok.L + shade * 0.24);
						const isWarm = ok.H >= 45 && ok.H < 115;
						const fallbackTarget = isWarm ? 32 : (ok.H < 45 || ok.H >= 330 ? 356 : (ok.H >= 115 && ok.H < 180 ? 192 : 262));
						const targetH = hasCustomShadowTint && shadowTintOk.C > 0.008 ? shadowTintOk.H : fallbackTarget;
						const dH = shortestHueDelta(ok.H, targetH);
						const hMove = Math.min(Math.abs(dH), 12 * absS);
						const nH = (ok.H + Math.sign(dH) * hMove + 360) % 360;
						const nC = Math.max(0, Math.min(ok.C * (1 - 0.08 * absS), nL * 0.44));
						const result = oklchToRgb(nL, nC, nH);
						out.data[o] = result.r;
						out.data[o + 1] = result.g;
						out.data[o + 2] = result.b;
						out.data[o + 3] = a;
					} else {
						const posS = Math.min(1, shade);
						const nL = Math.min(0.96, ok.L + posS * 0.16);
						const targetH = hasCustomHighlightTint && highlightTintOk.C > 0.008 ? highlightTintOk.H : 65;
						const dH = shortestHueDelta(ok.H, targetH);
						const hMove = Math.min(Math.abs(dH), 8 * posS);
						const nH = (ok.H + Math.sign(dH) * hMove + 360) % 360;
						const nC = Math.max(0, Math.min(ok.C * (1 - 0.12 * posS), nL * 0.45));
						const result = oklchToRgb(nL, nC, nH);
						out.data[o] = result.r;
						out.data[o + 1] = result.g;
						out.data[o + 2] = result.b;
						out.data[o + 3] = a;
					}
				} else {
					const baseRgb = { r: src.data[o], g: src.data[o + 1], b: src.data[o + 2] };
					let result = null;
					// Try matching to the pixel's closest named hue-shifted ramp
					if (rampList.length > 0) {
						let bestRamp = null;
						let bestIdx = 0;
						let bestDist = Infinity;
						for (const r of rampList) {
							const hit = findNearestColorIndex(baseRgb, r.cols);
							if (hit.dist < bestDist) {
								bestDist = hit.dist;
								bestRamp = r;
								bestIdx = hit.index;
							}
						}
						if (bestRamp && bestDist < 140) {
							const stepShift = Math.round(shade * rampShiftStrength * (bestRamp.cols.length / 4));
							const targetIdx = Math.max(0, Math.min(bestRamp.cols.length - 1, bestIdx + stepShift));
							result = bestRamp.cols[targetIdx];
						}
					}
					if (!result) {
						// Fallback: gentle sector-safe OKLCH tonal adjustment (never swings warm tones to green)
						const ok = rgbToOklch(baseRgb.r, baseRgb.g, baseRgb.b);
						const nL = Math.max(0.09, Math.min(0.95, ok.L + shade * 0.20));
						const hShift = Math.abs(shade) * 10;
						const isWarm = ok.H >= 45 && ok.H < 115;
						const targetH = shade < 0 ? (isWarm ? 32 : 356) : 65;
						let dH = ((targetH - ok.H + 540) % 360) - 180;
						const nH = (ok.H + Math.sign(dH) * Math.min(Math.abs(dH), hShift) + 360) % 360;
						const nC = Math.max(0, Math.min(ok.C * (shade < 0 ? 0.94 : 0.90), nL * 0.42));
						result = oklchToRgb(nL, nC, nH);
					}
					out.data[o] = result.r;
					out.data[o + 1] = result.g;
					out.data[o + 2] = result.b;
					out.data[o + 3] = a;
				}
			}
		}
	}

	return PNG.sync.write(out);
}

/**
 * Applies 3D-projected procedural pixel-art patterns strictly inside regionFaces.
 * Supports: scales, feathers, fur, stripes, spots, rosettes, countershade, mottle, wood_grain, stone_cracks, metal_brushed
 */
export function generatePatternOverlay(srcPngBuffer, manifest, regionFaces, options = {}) {
	const asGlazeLayer = !!options.as_glaze_layer;
	const src = PNG.sync.read(srcPngBuffer);
	const w = src.width, h = src.height;
	const out = new PNG({ width: w, height: h });
	if (asGlazeLayer) {
		out.data.fill(0);
	} else {
		src.data.copy(out.data);
	}

	const pattern = options.pattern || 'tactile_hide';
	const scale = Math.max(0.15, Number(options.scale) || 1.0);
	const strength = Math.max(0, Math.min(1, options.strength ?? 0.65));
	const seed = Number(options.seed) || 42;
	const dither = options.dither || 'none';
	const colors = (options.colors || []).map((c) => hexToRgb(c));
	const rampOk = colors.map((c) => rgbToOklch(c.r, c.g, c.b));
	const primaryCol = colors[0] || hexToRgb(options.color || '#3d4f33');
	const secondaryCol = colors[1] || hexToRgb(options.secondary_color || '#c7b88c');
	const darkCol = colors[2] || {
		r: clampByte(primaryCol.r * 0.72),
		g: clampByte(primaryCol.g * 0.72),
		b: clampByte(primaryCol.b * 0.72),
	};
	const lightCol = colors[3] || {
		r: clampByte(primaryCol.r * 1.15),
		g: clampByte(primaryCol.g * 1.14),
		b: clampByte(primaryCol.b * 1.08),
	};

	const minY = options.min_y ?? manifest.bounds.min[1];
	const maxY = options.max_y ?? manifest.bounds.max[1];
	const spanY = Math.max(0.5, maxY - minY);

	// Precompute per-cube world axis extents for longitudinal_gradient & skin_folds
	const cubeExtents = new Map();
	if (pattern === 'longitudinal_gradient' || pattern === 'skin_folds') {
		for (const f of regionFaces) {
			let ex = cubeExtents.get(f.cube_uuid);
			if (!ex) {
				ex = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
				cubeExtents.set(f.cube_uuid, ex);
			}
			for (const p of Object.values(f.corners_world)) {
				for (let k = 0; k < 3; k++) {
					if (p[k] < ex.min[k]) ex.min[k] = p[k];
					if (p[k] > ex.max[k]) ex.max[k] = p[k];
				}
			}
		}
	}

	// Precompute continuous 3D world-space chain envelope for zero-cliff joined-cube patterns!
	const chainEnv = (pattern === 'world_countershade' || pattern === 'scalloped_arches')
		? computeChainEnvelope(regionFaces, options.axis === 'x' || options.axis === 'z' ? options.axis : 'auto')
		: null;

	for (const face of regionFaces) {
		const isTop = face.world_normal[1] > 0.6;
		const isBottom = face.world_normal[1] < -0.6;
		// Per-face vertical extents for local-to-face organic transitions
		let fMinY = Infinity, fMaxY = -Infinity;
		for (const p of Object.values(face.corners_world)) {
			if (p[1] < fMinY) fMinY = p[1];
			if (p[1] > fMaxY) fMaxY = p[1];
		}

		for (let ly = 0; ly < face.rect.h; ly++) {
			for (let lx = 0; lx < face.rect.w; lx++) {
				const px = face.rect.x + lx;
				const py = face.rect.y + ly;
				if (px < 0 || py < 0 || px >= w || py >= h) continue;
				const o = (py * w + px) * 4;
				const pW = sampleFaceWorldPos(face, lx, ly);
				const [wx, wy, wz] = pW;

				let hitCol = null;
				let mix = strength;
				let forceErase = false;
				let forceCrisp = false;

				if (pattern === 'world_countershade') {
					// F&A-grade continuous 3D chain countershading: ZERO per-cube seam cliffs + crisp discrete palette steps!
					const ramp = colors.length >= 2 ? colors : [primaryCol, secondaryCol];
					const nMax = ramp.length - 1;
					const midDist = Math.abs((lx + 0.5) / Math.max(1, face.rect.w) - 0.5) * 2;
					const pxScale = Math.max(1, Array.isArray(manifest.scale) ? manifest.scale[0] : (manifest.scale || 1));
					const nOrg = fbm3D(wx * 0.45 * scale * pxScale, wy * 0.45 * scale * pxScale, wz * 0.45 * scale * pxScale, 2, seed);
					const tooth = (((Math.floor(wx * pxScale) + Math.floor(wy * pxScale) + Math.floor(wz * pxScale)) & 1) ? 0.045 : -0.045);
					const jitter = (nOrg - 0.5) * 0.14 + tooth;
					if (isTop) {
						// Crisp dark dorsal weave across only darkest 2-3 steps!
						const topSteps = Math.min(nMax, 2);
						const idx = Math.max(0, Math.min(topSteps, Math.round((midDist * 0.45 + nOrg * 0.55) * topSteps)));
						hitCol = ramp[idx];
						mix = 1.0;
						forceCrisp = true;
					} else if (isBottom) {
						// Crisp bright belly weave across only brightest 2-3 steps!
						const botStart = Math.max(0, nMax - 2);
						const span = nMax - botStart;
						const u = Math.max(0, Math.min(1, 1 - midDist * 0.48 - (nOrg - 0.5) * 0.52));
						const idx = Math.max(botStart, Math.min(nMax, botStart + Math.round(u * span)));
						hitCol = ramp[idx];
						mix = 1.0;
						forceCrisp = true;
					} else {
						const envT = chainEnv.getT(wx, wy, wz);
						const split = options.split ?? 0.56;
						const softness = options.softness ?? 0.44;
						let t = 0.5 + (envT + jitter - split) / Math.max(0.14, softness);
						t = Math.max(0, Math.min(1, t));
						const idx = Math.min(nMax, Math.max(0, Math.round(t * nMax)));
						hitCol = ramp[idx];
						mix = 1.0;
						forceCrisp = true;
					}
				} else if (pattern === 'crisp_scale_weave') {
					// Calm parity-free hide clusters: darker spine midline softening outward on up faces (matches F&A midMinusEdgeL < 0!)
					const ramp = colors.length >= 2 ? colors : [darkCol, primaryCol, lightCol];
					const nMax = ramp.length - 1;
					const pxScale = Math.max(1, Array.isArray(manifest.scale) ? manifest.scale[0] : (manifest.scale || 1));
					const gx = wx * 0.42 * scale * pxScale;
					const gz = wz * 0.42 * scale * pxScale;
					const n = fbm3D(gx, wy * 0.45 * scale * pxScale, gz, 2, seed);
					const midDist = (isTop || isBottom) ? Math.abs((lx + 0.5) / Math.max(1, face.rect.w) - 0.5) * 2 : 0.5;
					let u;
					if (isTop) u = midDist * 0.55 + n * 0.45;
					else if (isBottom) u = 1 - (midDist * 0.55 + (1 - n) * 0.45);
					else u = n;
					u = Math.max(0, Math.min(1, u));
					hitCol = ramp[Math.min(nMax, Math.max(0, Math.round(u * nMax)))];
					mix = 1.0;
					forceCrisp = true;
				} else if (pattern === 'crisp_fur_weave') {
					// Strict 3-5 palette-color vertical/axis-aligned fur strands (zero airbrush!)
					const ramp = colors.length >= 2 ? colors : [darkCol, primaryCol, lightCol];
					const nMax = ramp.length - 1;
					const axis = options.axis && options.axis !== 'auto' ? options.axis : 'y';
					const pxScale = Math.max(1, Array.isArray(manifest.scale) ? manifest.scale[0] : (manifest.scale || 1));
					const sx = (axis === 'x' ? 0.24 : 1.25) * scale * pxScale;
					const sy = (axis === 'y' ? 0.22 : 1.22) * scale * pxScale;
					const sz = (axis === 'z' ? 0.24 : 1.25) * scale * pxScale;
					const flow = fbm3D(wx * sx, wy * sy, wz * sz, 2, seed);
					const hS = hash3(Math.floor(wx * pxScale) + lx, Math.floor(wz * pxScale), 5, seed + 41);
					if (options.fringe_bottom && !isTop && !isBottom && ly >= face.rect.h - 2) {
						const keepRow = ly === face.rect.h - 2 ? hS > 0.24 : hS > 0.62;
						if (!keepRow) {
							forceErase = true;
							hitCol = primaryCol;
						}
					}
					if (!forceErase) {
						const u = Math.max(0, Math.min(1, flow * 0.72 + hS * 0.28));
						hitCol = ramp[Math.min(nMax, Math.max(0, Math.round(u * nMax)))];
						mix = 1.0;
						forceCrisp = true;
					}
				} else if (pattern === 'scalloped_arches') {
					// Continuous 3D symmetrical gothic flank arches across joined torso+neck+tail + tucked pebble spots!
					if (isBottom) continue;
					const ramp = colors.length >= 3 ? colors : [primaryCol, darkCol, secondaryCol, lightCol];
					const envT = chainEnv.getT(wx, wy, wz);
					const archCount = Math.max(2, Number(options.arch_count) || Math.round(chainEnv.spanA / 9 * scale) || 5);
					const archH = options.arch_height ?? 0.44;
					const coord = chainEnv.axis === 0 ? wx : wz;
					const phase = ((coord - chainEnv.minA) / chainEnv.spanA) * archCount;
					const localU = ((phase % 1) + 1) % 1; // 0..1 across each arch bay
					const bayIdx = Math.floor(phase);
					// Pointed gothic arch profile (0 at sides -> 1 at peak!)
					const archShape = Math.pow(Math.sin(localU * Math.PI), 0.75);
					const archTop = 0.26 + (1 - archShape) * archH;
					const tooth = (((lx + ly) & 1) ? 0.03 : -0.03);
					if (isTop) continue;
					const pxScale = Math.max(1, Array.isArray(manifest.scale) ? manifest.scale[0] : (manifest.scale || 1));
					if (envT < archTop + tooth) {
						// Inside dark scalloped dorsal arch hanging down from spine
						hitCol = envT > archTop - 0.10 ? ramp[1] : ramp[0];
						mix = 1.0;
						forceCrisp = true;
					} else if (options.spot_colors && options.spot_colors.length > 0 && archShape > 0.35) {
						// Optional tucked pebble spots right inside each arch bay!
						const spotDark = hexToRgb(options.spot_colors[0]);
						const spotMid = hexToRgb(options.spot_colors[1] || options.spot_colors[0]);
						const sDist = Math.hypot((localU - 0.5) * 2.2, (envT - (archTop + 0.22)) * 3.4);
						const subOff = Math.hypot((localU - 0.26) * 2.8, (envT - (archTop + 0.32)) * 4.2);
						const subOff2 = Math.hypot((localU - 0.74) * 2.8, (envT - (archTop + 0.32)) * 4.2);
						if (sDist < 0.36 || (bayIdx % 2 === 0 && subOff < 0.28) || (bayIdx % 2 === 1 && subOff2 < 0.28)) {
							hitCol = sDist < 0.22 ? spotDark : spotMid;
							mix = 1.0;
							forceCrisp = true;
						} else if (sDist < 0.52 && pxScale >= 1) {
							hitCol = spotMid;
							mix = 1.0;
							forceCrisp = true;
						} else continue;
					} else continue;
				} else if (pattern === 'crisp_rosettes') {
					// F&A Smilodon open donut rosettes: crisp 1px shade-aware dark ring + golden core + guaranteed bright spacing!
					if (isBottom) continue;
					const pxScale = Math.max(1, Array.isArray(manifest.scale) ? manifest.scale[0] : (manifest.scale || 1));
					const cellSize = 4.6 / (scale * pxScale);
					const warp = (fbm3D(wx * 0.38 * scale, wy * 0.38 * scale, wz * 0.38 * scale, 2, seed) - 0.5) * (0.45 / pxScale);
					const cell = nearestCell3D(wx + warp, wy + warp * 0.5, wz - warp, cellSize, seed + 19);
					if (cell.id < 0.16) continue;
					// Keep rosettes strictly separated inside their cell so golden fur always breathes between them!
					const R = Math.min(cellSize * 0.38, (1.35 + cell.id * 0.35) / (scale * pxScale));
					const d = cell.dist;
					const gapAngle = (cell.id * Math.PI * 2 * 5.7) % (Math.PI * 2);
					const ang = Math.atan2(cell.vec[1] + cell.vec[0] * 0.5, cell.vec[2] + cell.vec[0] * 0.5);
					const inGap = Math.abs(Math.atan2(Math.sin(ang - gapAngle), Math.cos(ang - gapAngle))) < 0.45;
					const ringRamp = colors.length >= 2 ? colors : [primaryCol];
					if (d > R * 0.42 && d <= R * 1.02 && !inGap) {
						if (options.shade_aware !== false && src.data[o + 3] > 0 && ringRamp.length >= 2) {
							const okU = rgbToOklch(src.data[o], src.data[o + 1], src.data[o + 2]);
							const tL = Math.max(0, Math.min(1, (okU.L - 0.30) / 0.55));
							hitCol = ringRamp[Math.min(ringRamp.length - 1, Math.round(tL * (ringRamp.length - 1)))];
						} else {
							hitCol = ringRamp[0];
						}
						mix = 1.0;
						forceCrisp = true;
					} else if (d <= R * 0.42 && options.secondary_color) {
						hitCol = hexToRgb(options.secondary_color);
						mix = 1.0;
						forceCrisp = true;
					} else continue;
				} else if (pattern === 'tactile_hide') {
					// F&A-calibrated cylindrical rest-zone volume + organic diagonal/diamond hide grain!
					const hasRamp = rampOk.length >= 2;
					const midDist = Math.abs((lx + 0.5) / Math.max(1, face.rect.w) - 0.5) * 2; // 0 midline -> 1 outer edge
					// Rotated 3D diagonal coordinates for natural diamond/pebbled scale flow
					const uDiag = (wx + wz) * 0.62 * scale;
					const vDiag = (wx - wz) * 0.62 * scale;
					const grain = fbm3D(uDiag, wy * 0.78 * scale, vDiag, 2, seed);
					const fine = hash3(Math.floor(wx * 2.2) + lx, Math.floor(wy * 2.2) + ly, Math.floor(wz * 2.2), seed + 19);
					const diagParity = ((lx + ly) & 1) ? 0.14 : -0.14;
					const diagMod = diagParity * (0.45 + 0.55 * grain) + (fine - 0.5) * 0.24 + (grain - 0.5) * 0.36;
					// Automatically keep rest-zone ΔL inside F&A's sweet spot (~6–12%) even if given a full body ramp!
					const rampSpan = hasRamp ? Math.abs(rampOk[rampOk.length - 1].L - rampOk[0].L) : 0;
					const restSpan = rampSpan > 0.18 ? Math.max(0.12, Math.min(0.85, 0.11 / rampSpan)) : 0.85;
					if (isTop) {
						if (hasRamp) {
							// Darkest along spine center (midDist=0), gently lifting toward shoulders (midDist=1)
							const localU = Math.max(0, Math.min(1, 0.10 + midDist * 0.42 + diagMod * 0.48));
							const t = localU * restSpan;
							hitCol = sampleRampOklch(rampOk, t);
						} else {
							const srcOk = rgbToOklch(src.data[o], src.data[o + 1], src.data[o + 2]);
							const dL = (midDist - 0.45) * 0.045 + diagMod * 0.055;
							hitCol = oklchToRgb(Math.max(0.08, Math.min(0.95, srcOk.L + dL)), Math.max(0, srcOk.C * (1 - 0.05 * Math.abs(dL))), srcOk.H);
						}
						mix = strength;
					} else if (isBottom) {
						if (hasRamp) {
							// Brightest along sternum center (midDist=0), gently deepening toward sides (midDist=1)
							const localU = Math.max(0, Math.min(1, 0.10 + midDist * 0.42 + diagMod * 0.48));
							const t = 1 - localU * restSpan;
							hitCol = sampleRampOklch(rampOk, t);
						} else {
							const srcOk = rgbToOklch(src.data[o], src.data[o + 1], src.data[o + 2]);
							const dL = (0.45 - midDist) * 0.055 + diagMod * 0.065;
							hitCol = oklchToRgb(Math.max(0.08, Math.min(0.96, srcOk.L + dL)), Math.max(0, srcOk.C * 0.96), srcOk.H);
						}
						mix = strength;
					} else {
						// Subtle diagonal pebbled grain across flanks/limbs/rear frills to break flat horizontal runs
						if (src.data[o + 3] === 0 && !options.fill_empty && !asGlazeLayer) continue;
						const baseOk = rgbToOklch(src.data[o], src.data[o + 1], src.data[o + 2]);
						const sideGrain = fbm3D((lx + ly * 0.65) * 0.55 * scale + wx * 0.25, wy * 0.52 * scale, (wz - ly * 0.4) * 0.42 * scale, 2, seed + 11);
						const micro = ((lx + ly) & 1 ? 0.028 : -0.028) * (0.4 + 0.6 * sideGrain) + (fine - 0.5) * 0.052 + (sideGrain - 0.5) * 0.075;
						if (hasRamp && asGlazeLayer) {
							hitCol = sampleRampOklch(rampOk, Math.max(0, Math.min(1, 0.5 + micro * 3.5)));
							mix = Math.min(1, Math.abs(micro) * 5.0 * strength + 0.12 * strength);
						} else {
							const nL = Math.max(0.07, Math.min(0.96, baseOk.L + micro * (0.65 + 0.75 * strength)));
							hitCol = oklchToRgb(nL, Math.max(0, Math.min(baseOk.C * (1 + (micro < 0 ? 0.06 : -0.04)), nL * 0.44)), baseOk.H);
							mix = Math.min(1, strength * 0.72);
						}
					}
				} else if (pattern === 'drip_countershade') {
					// F&A-calibrated continuous OKLCH countershading with deep vertical dorsal drip-arches (ZERO horizontal banding!)
					const localRampOk = rampOk.length >= 2 ? rampOk : [rgbToOklch(primaryCol.r, primaryCol.g, primaryCol.b), rgbToOklch(secondaryCol.r, secondaryCol.g, secondaryCol.b)];
					const midDist = Math.abs((lx + 0.5) / Math.max(1, face.rect.w) - 0.5) * 2;
					const uDiag = (wx + wz) * 0.58 * scale;
					const vDiag = (wx - wz) * 0.58 * scale;
					const grain = fbm3D(uDiag, wy * 0.68 * scale, vDiag, 2, seed + 5);
					const fine = hash3(Math.floor(wx * 2.1) + lx, Math.floor(wy * 2.1) + ly, Math.floor(wz * 2.1), seed + 29);
					const diagBreak = (((lx ^ ly) & 1) ? 0.048 : -0.048) * (0.35 + 0.65 * grain) + (fine - 0.5) * 0.068;

					if (isTop) {
						// Calm tactile dorsal surface: darker spine midline + subtle diagonal grain (3-4 close tones, NEVER flat!)
						const tTop = Math.max(0, Math.min(0.32, 0.04 + midDist * 0.14 + (grain - 0.5) * 0.09 + diagBreak * 0.65));
						hitCol = sampleRampOklch(localRampOk, tTop);
						mix = strength;
					} else if (isBottom) {
						// Bright tactile belly: brighter sternum midline + feathered edges (3-4 close tones, NEVER flat!)
						const tBot = Math.max(0.68, Math.min(1.0, 0.96 - midDist * 0.16 + (grain - 0.5) * 0.09 + diagBreak * 0.72));
						hitCol = sampleRampOklch(localRampOk, tBot);
						mix = strength;
					} else {
						const localT = face.rect.h > 1 ? ly / (face.rect.h - 1) : 0.5;
						const worldT = 1 - Math.max(0, Math.min(1, (wy - minY) / spanY));
						const split = options.split ?? 0.56;
						const softness = options.softness ?? 0.70;
						const dripDepth = options.drip_depth ?? 0.36;
						const baseT = face.up_axis === '-Y' ? (localT * 0.62 + worldT * 0.38) : worldT;

						// Multi-frequency warped vertical/diagonal dorsal drip-arches cutting down into the flank!
						const zCoord = wz + Math.abs(wx) * 0.42;
						const warp = (fbm3D(wx * 0.28 * scale, wy * 0.22 * scale, wz * 0.28 * scale, 2, seed) - 0.5) * 1.4;
						const primaryDrip = Math.pow(0.5 + 0.5 * Math.sin(zCoord * 0.72 * scale + warp * 2.2 + seed * 0.17), 1.6);
						const secondaryDrip = Math.pow(0.5 + 0.5 * Math.sin(zCoord * 1.45 * scale - warp * 1.5 + 1.9), 2.1) * 0.42;
						// Fade drip reach gently near absolute bottom so belly edge stays clean
						const dripMask = Math.max(0, Math.min(1, 1.15 - localT * 0.85));
						const arch = (primaryDrip * 0.75 + secondaryDrip) * dripDepth * dripMask;
						const organic = (fbm3D(wx * 0.34 * scale, wy * 0.30 * scale, wz * 0.34 * scale, 3, seed + 13) - 0.5) * 0.22;

						// Note: lower t = darker dorsal; subtracting arch drags dark dorsal fingers DOWNWARD!
						let t = 0.5 + (baseT - arch + organic + diagBreak - split) / Math.max(0.20, softness);
						t = Math.max(0, Math.min(1, t));
						hitCol = sampleRampOklch(localRampOk, t);
						mix = strength;
					}
				} else if (pattern === 'pebble_spots') {
					// F&A lower-flank / thigh / leg discrete 1-3px pebble spots with soft 1px AA halos + subtle light flecks
					// Normalized by manifest.scale so HD (2x+) textures keep crisp pixel-art spot density!
					if (!options.include_rest && (isTop || isBottom)) continue;
					const bandCenter = options.band_center ?? 0.58;
					const bandWidth = options.band_width ?? 0.46;
					const localT = face.rect.h > 1 ? ly / (face.rect.h - 1) : 0.5;
					const band = (isTop || isBottom) ? 0.72 : Math.exp(-Math.pow((localT - bandCenter) / Math.max(0.14, bandWidth), 2));
					if (band < 0.22) continue;

					const pxScale = Math.max(1, Array.isArray(manifest.scale) ? manifest.scale[0] : (manifest.scale || 1));
					const cellSize = 3.8 / (scale * pxScale);
					const warpN = (fbm3D(wx * 0.55 * scale * pxScale, wy * 0.55 * scale * pxScale, wz * 0.55 * scale * pxScale, 2, seed) - 0.5) * (0.45 / pxScale);
					const cell = nearestCell3D(wx + warpN, wy + warpN * 0.5, wz - warpN, cellSize, seed);
					const radius = (0.85 + cell.id * 0.62) / (scale * pxScale);
					const d = cell.dist;
					if (cell.id > 0.22) {
						if (d < radius * 0.64) {
							hitCol = primaryCol;
							mix = strength * (0.72 + 0.28 * band);
						} else if (d < radius * 1.15) {
							const haloFalloff = 1 - (d - radius * 0.64) / Math.max(0.04, radius * 0.51);
							hitCol = colors[1] || primaryCol;
							mix = strength * (0.42 + 0.28 * band) * haloFalloff;
						} else continue;
					} else if (colors.length >= 3 && d < radius * 0.58) {
						// Subtle pale osteoderm fleck nestled between dark spots
						hitCol = colors[2];
						mix = strength * band * 0.58;
					} else continue;
				} else if (pattern === 'painterly_rosettes') {
					// F&A Smilodon open irregular C/O-ring rosettes with warm amber interiors
					if (isBottom) continue;
					const localT = face.rect.h > 1 ? ly / (face.rect.h - 1) : 0.4;
					if (!isTop && localT > 0.80) continue;
					const fade = isTop ? 0.94 : Math.max(0, Math.min(1, (0.82 - localT) / 0.28));

					const pxScale = Math.max(1, Array.isArray(manifest.scale) ? manifest.scale[0] : (manifest.scale || 1));
					const cellSize = 4.8 / (scale * pxScale);
					const warp = (fbm3D(wx * 0.40 * scale, wy * 0.40 * scale, wz * 0.40 * scale, 2, seed) - 0.5) * (0.65 / pxScale);
					const cell = nearestCell3D(wx + warp, wy + warp * 0.5, wz - warp, cellSize, seed + 9);
					if (cell.id < 0.12) continue;
					const R = (1.55 + cell.id * 0.72) / (scale * pxScale);
					const d = cell.dist + warp * 0.22;
					const gapAngle = (cell.id * Math.PI * 2 * 5.7) % (Math.PI * 2);
					const ang = Math.atan2(cell.vec[1] + cell.vec[0] * 0.5, cell.vec[2] + cell.vec[0] * 0.5);
					const angDiff = Math.abs(Math.atan2(Math.sin(ang - gapAngle), Math.cos(ang - gapAngle)));
					const inGap = angDiff < 0.52;

					if (d > R * 0.44 && d < R * 0.98 && !inGap) {
						const edgeSoft = d > R * 0.78 ? 1 - (d - R * 0.78) / (R * 0.22) : (d < R * 0.56 ? (d - R * 0.44) / (R * 0.12) : 1);
						hitCol = primaryCol;
						mix = strength * fade * (0.56 + 0.42 * Math.max(0, Math.min(1, edgeSoft)));
					} else if (d <= R * 0.48 && colors.length >= 2) {
						hitCol = secondaryCol;
						mix = strength * fade * 0.76;
					} else continue;
				} else if (pattern === 'painterly_fur') {
					// F&A Mammoth / Smilodon flowing vertical hair locks + optional jagged alpha-cutout bottom fringe
					const axis = options.axis && options.axis !== 'auto' ? options.axis : 'y';
					const sx = axis === 'x' ? 0.24 : 1.38;
					const sy = axis === 'y' ? 0.22 : 1.35;
					const sz = axis === 'z' ? 0.24 : 1.38;
					const flow = fbm3D(wx * sx * scale, wy * sy * scale, wz * sz * scale, 3, seed);
					const tuft = fbm3D(wx * sx * 2.1 * scale, wy * sy * 1.4 * scale, wz * sz * 2.1 * scale, 2, seed + 17);
					const strandHash = hash3(Math.floor(wx * 1.6) + lx, Math.floor(wz * 1.6), 3, seed + 53);

					if (options.fringe_bottom && !isTop && !isBottom && ly >= face.rect.h - 2) {
						const keepRow = ly === face.rect.h - 2 ? strandHash > 0.22 : strandHash > 0.62;
						if (!keepRow) {
							forceErase = true;
							hitCol = primaryCol;
						}
					}

					if (!forceErase) {
						const diagBias = ((lx + ly) & 1 ? 0.04 : -0.04) * tuft;
						const t = Math.max(0, Math.min(1, flow * 0.62 + tuft * 0.28 + (strandHash - 0.5) * 0.16 + diagBias));
						if (rampOk.length >= 2) {
							hitCol = sampleRampOklch(rampOk, t);
							mix = strength;
						} else if (t < 0.42) {
							hitCol = darkCol;
							mix = strength * (0.42 - t) * 2.0;
						} else if (t > 0.60) {
							hitCol = lightCol;
							mix = strength * (t - 0.60) * 1.8;
						} else continue;
					}
				} else if (pattern === 'layered_feathers') {
					// F&A Dodo / Therizinosaurus staggered V-chevron plumage tiers with sunlit tips + 1px cast shadow underneath
					const rowH = Math.max(2.0, 3.0 / scale);
					const colW = Math.max(2.0, 3.0 / scale);
					const nWarp = (fbm3D(wx * 0.45 * scale, wy * 0.45 * scale, wz * 0.45 * scale, 2, seed) - 0.5) * 0.45;
					const rowIdx = Math.floor((ly + nWarp) / rowH);
					const uShifted = lx + ((rowIdx & 1) * colW * 0.5) + nWarp * 0.6;
					const colPhase = ((uShifted % colW) + colW) % colW / colW; // 0..1 across feather width
					const vCurve = Math.abs(colPhase - 0.5) * 2; // 0 center shaft -> 1 outer edge
					const localV = (((ly + nWarp - vCurve * 0.85) % rowH) + rowH) % rowH / rowH; // 0 top base -> 1 bottom tip
					const shadeVar = hash3(Math.floor(uShifted / colW), rowIdx, Math.floor(wz * 0.5), seed + 41);

					if (localV > 0.72) {
						hitCol = colors[0] || darkCol; // crisp 1px cast shadow under tip
						mix = strength * (0.58 + 0.25 * shadeVar);
					} else if (localV > 0.48 && vCurve < 0.78) {
						hitCol = colors[2] || lightCol; // sunlit feather rim near tip
						mix = strength * (0.48 + 0.28 * (1 - vCurve));
					} else if (colors.length >= 2) {
						hitCol = sampleRampOklch(rampOk, Math.max(0.15, Math.min(0.85, 0.35 + shadeVar * 0.38 - vCurve * 0.14)));
						mix = strength * 0.78;
					} else continue;
				} else if (pattern === 'dorsal_chevrons') {
					// F&A Mosasaurus / T-Rex / Stegosaurus repeating V-chevrons on back & arching rib/tail bands on sides
					if (isBottom) continue;
					const warp = (fbm3D(wx * 0.26 * scale, wy * 0.26 * scale, wz * 0.26 * scale, 2, seed) - 0.5) * 1.1;
					const feather = (hash3(Math.floor(wx * 2) + lx, Math.floor(wy * 2) + ly, Math.floor(wz * 2), seed + 23) - 0.5) * 0.18;
					if (isTop) {
						const vCoord = Math.abs(wx) * 0.75 + wz * 0.9 + warp;
						const wave = Math.sin(vCoord * 0.88 * scale);
						if (wave + feather > 0.34) {
							hitCol = primaryCol;
							mix = strength * (wave > 0.58 ? 0.92 : 0.56);
						} else if (colors.length >= 2 && wave + feather > 0.10) {
							hitCol = secondaryCol;
							mix = strength * 0.36;
						} else continue;
					} else {
						const localT = face.rect.h > 1 ? ly / (face.rect.h - 1) : 0.5;
						const archShift = localT * (options.reverse ? -1.4 : 1.4);
						const zWave = Math.sin((wz + archShift + warp * 0.7) * 0.82 * scale);
						const taper = Math.max(0, 1.0 - localT * 0.65);
						const thresh = 0.22 + (1 - taper) * 0.55;
						if (zWave + feather > thresh) {
							hitCol = primaryCol;
							mix = strength * taper * (zWave > thresh + 0.26 ? 0.90 : 0.52);
						} else if (colors.length >= 2 && zWave + feather > thresh - 0.20) {
							hitCol = secondaryCol;
							mix = strength * taper * 0.34;
						} else continue;
					}
				} else if (pattern === 'skin_folds') {
					// F&A Mammoth trunk / neck / joint concentric curved U-shaped wrinkles + ridge highlights
					const ex = cubeExtents.get(face.cube_uuid);
					const axis = options.axis && options.axis !== 'auto'
						? (options.axis === 'x' ? 0 : options.axis === 'y' ? 1 : 2)
						: (() => {
							const dx = ex.max[0] - ex.min[0];
							const dy = ex.max[1] - ex.min[1];
							const dz = ex.max[2] - ex.min[2];
							return dy >= dx && dy >= dz ? 1 : dz >= dx ? 2 : 0;
						})();
					const spacing = Math.max(1.8, 2.5 / scale);
					const midDist = Math.abs((lx + 0.5) / Math.max(1, face.rect.w) - 0.5) * 2;
					const curve = midDist * midDist * 0.95;
					const pos = (pW[axis] + curve) / spacing;
					const phase = ((pos % 1) + 1) % 1;
					const jitter = (hash3(lx, ly, Math.floor(pW[axis]), seed) - 0.5) * 0.08;
					if (phase + jitter < 0.24) {
						hitCol = primaryCol; // crisp dark crease
						mix = strength * 0.72;
					} else if (phase + jitter > 0.28 && phase + jitter < 0.48) {
						hitCol = colors[1] || lightCol; // subtle lit skin ridge right below crease
						mix = strength * 0.42;
					} else continue;
				} else if (pattern === 'organic_countershade') {
					// Biological dorsal-to-ventral countershading using ordered ramp colors (darkest -> brightest)
					const ramp = colors.length >= 3 ? colors : [primaryCol, secondaryCol];
					const nMax = ramp.length - 1;
					const micro = (fbm3D(wx * 0.45 * scale, wy * 0.45 * scale, wz * 0.45 * scale, 2, seed + 5) - 0.5) * 0.08;
					if (isTop) {
						// Calm dark dorsal rest zone (only 0..1 adjacent tones!)
						const idx = micro > 0.025 && nMax >= 1 ? 1 : 0;
						hitCol = ramp[idx];
						mix = strength;
					} else if (isBottom) {
						// Calm bright belly rest zone (only N-2..N-1 adjacent tones!)
						const idx = micro < -0.025 && nMax >= 1 ? nMax - 1 : nMax;
						hitCol = ramp[idx];
						mix = strength;
					} else {
						// Side/front/back faces: scalloped arch transition from dark top to bright bottom
						// Blend local face vertical position with world height so torso/neck/tail connect smoothly
						const localT = face.rect.h > 1 ? ly / (face.rect.h - 1) : 0.5;
						const worldT = 1 - Math.max(0, Math.min(1, (wy - minY) / spanY));
						const split = options.split ?? 0.52;
						const baseT = face.up_axis === '-Y' ? (localT * 0.62 + worldT * 0.38) : worldT;
						// Scalloped natural arch wave along Z/X (zero Bayer checkerboard!)
						const archFreq = 0.55 * scale;
						const wave = Math.sin((wz + Math.abs(wx) * 0.35) * archFreq + seed * 0.3) * 0.11;
						const organic = (fbm3D(wx * 0.24 * scale, wy * 0.24 * scale, wz * 0.24 * scale, 2, seed) - 0.5) * 0.18;
						const softness = options.softness ?? 0.68;
						let t = 0.5 + (baseT + wave + organic + micro - split) / Math.max(0.15, softness);
						t = Math.max(0, Math.min(1, t));
						const idx = Math.min(nMax, Math.max(0, Math.round(t * nMax)));
						hitCol = ramp[idx];
						mix = strength;
					}
				} else if (pattern === 'dappled_flank') {
					// Calm organic mottling concentrated along the mid-flank transition band
					if (isTop || isBottom) continue;
					const ramp = colors.length >= 2 ? colors : [primaryCol, darkCol];
					const localT = face.rect.h > 1 ? ly / (face.rect.h - 1) : 0.5;
					const band = Math.exp(-Math.pow((localT - (options.split ?? 0.52)) / 0.28, 2));
					if (band < 0.28) continue;
					const n = fbm3D(wx * 0.36 * scale, wy * 0.36 * scale, wz * 0.36 * scale, 3, seed);
					if (n > 0.60) {
						hitCol = ramp[0]; // subtle darker spot cluster
						mix = strength * band * 0.85;
					} else if (n < 0.34) {
						hitCol = ramp[ramp.length - 1]; // subtle lighter fleck
						mix = strength * band * 0.65;
					} else continue;
				} else if (pattern === 'longitudinal_gradient') {
					// Smooth root-to-tip tonal sweep along bone/cube primary axis (ideal for horns, claws, spikes!)
					const ramp = colors.length >= 2 ? colors : [darkCol, lightCol];
					const ex = cubeExtents.get(face.cube_uuid);
					const axis = options.axis && options.axis !== 'auto'
						? (options.axis === 'x' ? 0 : options.axis === 'y' ? 1 : 2)
						: (() => {
							const dx = ex.max[0] - ex.min[0];
							const dy = ex.max[1] - ex.min[1];
							const dz = ex.max[2] - ex.min[2];
							return dz >= dx && dz >= dy ? 2 : dx >= dy ? 0 : 1;
						})();
					const span = Math.max(0.1, ex.max[axis] - ex.min[axis]);
					let t = (pW[axis] - ex.min[axis]) / span;
					if (options.reverse) t = 1 - t;
					t = Math.max(0, Math.min(1, t));
					// Clean root-to-tip ramp by default (noise=0 for matte keratin horns/beaks!)
					const noiseAmp = Number(options.noise ?? 0);
					const grain = noiseAmp > 0 ? (fbm3D(pW[axis] * 0.45 * scale, 0.5, 0.5, 2, seed) - 0.5) * noiseAmp : 0;
					t = Math.max(0, Math.min(1, t + grain));
					const idx = Math.min(ramp.length - 1, Math.max(0, Math.round(t * (ramp.length - 1))));
					hitCol = ramp[idx];
					mix = strength;
				} else if (pattern === 'subtle_weave') {
					// Ultra-calm rest-zone hide/scale micro-variation (±1 subtle adjacent tone only)
					const n = fbm3D(wx * 0.65 * scale, wy * 0.65 * scale, wz * 0.65 * scale, 2, seed);
					if (n > 0.64) {
						hitCol = lightCol;
						mix = strength * 0.35;
					} else if (n < 0.36) {
						hitCol = darkCol;
						mix = strength * 0.35;
					} else continue;
				} else if (pattern === 'hip_saddle') {
					// Curved anatomical muscle/saddle arch over side faces of thighs/upper arms
					if (isTop || isBottom || face.rect.w < 4 || face.rect.h < 4) continue;
					const nx = (lx + 0.5) / face.rect.w - 0.5;
					const ny = (ly + 0.5) / face.rect.h;
					const arch = Math.sqrt(nx * nx * 3.0 + Math.pow(ny - 0.32, 2) * 1.4);
					if (arch < 0.52) {
						hitCol = darkCol;
						mix = strength * (arch < 0.34 ? 0.9 : 0.45);
					} else if (arch > 0.72 && arch < 0.88) {
						hitCol = lightCol;
						mix = strength * 0.45;
					} else continue;
				} else if (pattern === 'countershade') {
					// Dorsal-to-ventral gradient in true 3D height + face normal bias
					const hNorm = (wy - minY) / spanY;
					const split = options.split ?? 0.46;
					const soft = options.softness ?? 0.16;
					const organic = (fbm3D(wx * 0.25 * scale, wy * 0.25 * scale, wz * 0.25 * scale, 2, seed) - 0.5) * 0.14;
					const nBias = face.world_normal[1] * 0.16;
					let t = (hNorm + organic + nBias - (split - soft * 0.5)) / Math.max(0.02, soft);
					if (dither !== 'none') t += bayerThreshold(px, py, dither) * 0.75;
					if (t < 0.5) {
						hitCol = secondaryCol; // belly color
						mix = strength;
					} else {
						hitCol = primaryCol; // dorsal color
						mix = strength;
					}
				} else if (pattern === 'scales') {
					const row = Math.floor(ly / Math.max(1, 2 / scale));
					const colOff = (row & 1) * 1;
					const cellX = (lx + colOff) % Math.max(2, Math.round(3 / scale));
					const cellY = ly % Math.max(2, Math.round(2 / scale));
					const n = fbm3D(wx * 0.35, wy * 0.35, wz * 0.35, 2, seed);
					if (cellX === 0 && cellY === 1) {
						hitCol = darkCol;
						mix = strength * (0.4 + 0.5 * n);
					} else if (cellX === 1 && cellY === 0 && n > 0.35) {
						hitCol = lightCol;
						mix = strength * 0.45;
					} else continue;
				} else if (pattern === 'feathers') {
					const v = ly * scale;
					const u = lx * scale + (Math.floor(v / 2) & 1) * 0.5;
					const notch = Math.sin(u * 2.3 + seed) * 0.5 + 0.5;
					const ridge = ((v % 3) / 3);
					if (ridge > 0.72 && notch > 0.35) {
						hitCol = darkCol;
						mix = strength * 0.55;
					} else if (ridge < 0.25 && notch < 0.55) {
						hitCol = lightCol;
						mix = strength * 0.4;
					} else continue;
				} else if (pattern === 'fur') {
					const streak = fbm3D(wx * 0.9 * scale, wy * 0.28 * scale, wz * 0.9 * scale, 2, seed);
					if (streak > 0.62) {
						hitCol = lightCol;
						mix = strength * 0.5;
					} else if (streak < 0.36) {
						hitCol = darkCol;
						mix = strength * 0.55;
					} else continue;
				} else if (pattern === 'stripes') {
					const axis = options.axis || 'z';
					const coord = axis === 'x' ? wx : axis === 'y' ? wy : wz;
					const warp = (fbm3D(wx * 0.18, wy * 0.18, wz * 0.18, 2, seed) - 0.5) * 3.5;
					const wave = Math.sin((coord + warp) * 0.65 * scale);
					const thresh = options.threshold ?? 0.35;
					const bVal = dither !== 'none' ? bayerThreshold(px, py, dither) * 0.2 : 0;
					if (wave + bVal > thresh) {
						hitCol = options.stripe_color ? hexToRgb(options.stripe_color) : darkCol;
						mix = strength;
					} else continue;
				} else if (pattern === 'spots' || pattern === 'rosettes') {
					const n1 = fbm3D(wx * 0.32 * scale, wy * 0.32 * scale, wz * 0.32 * scale, 3, seed);
					if (pattern === 'rosettes' && n1 > 0.58 && n1 < 0.67) {
						hitCol = darkCol;
						mix = strength;
					} else if (n1 > (pattern === 'rosettes' ? 0.67 : 0.64)) {
						hitCol = pattern === 'rosettes' ? secondaryCol : darkCol;
						mix = strength;
					} else continue;
				} else if (pattern === 'mottle' || pattern === 'pixel_clusters') {
					const n = fbm3D(wx * 0.45 * scale, wy * 0.45 * scale, wz * 0.45 * scale, 3, seed);
					if (n > 0.62) {
						hitCol = lightCol;
						mix = strength * 0.55;
					} else if (n < 0.38) {
						hitCol = darkCol;
						mix = strength * 0.55;
					} else continue;
				} else if (pattern === 'wood_grain') {
					const ring = Math.sin((wx * 0.5 + fbm3D(wx * 0.2, wy * 0.08, wz * 0.5, 2, seed) * 4.5) * scale);
					if (ring > 0.45) { hitCol = darkCol; mix = strength * 0.55; }
					else if (ring < -0.6) { hitCol = lightCol; mix = strength * 0.35; }
					else continue;
				} else if (pattern === 'stone_cracks') {
					const n = Math.abs(fbm3D(wx * 0.55 * scale, wy * 0.55 * scale, wz * 0.55 * scale, 3, seed) - 0.5);
					if (n < 0.045) { hitCol = darkCol; mix = strength; }
					else if (n > 0.16 && n < 0.21) { hitCol = lightCol; mix = strength * 0.35; }
					else continue;
				} else if (pattern === 'metal_brushed') {
					const streak = hash3(0, wy * 2.5 * scale, Math.floor(wx * 0.35), seed);
					if (streak > 0.72) { hitCol = lightCol; mix = strength * 0.45; }
					else if (streak < 0.22) { hitCol = darkCol; mix = strength * 0.4; }
					else continue;
				}

				if (forceErase) {
					out.data[o] = 0;
					out.data[o + 1] = 0;
					out.data[o + 2] = 0;
					out.data[o + 3] = 0;
					continue;
				}
				if (!hitCol) continue;
				if (!asGlazeLayer && options.preserve_alpha !== false && src.data[o + 3] === 0 && !options.fill_empty) continue;

				if (asGlazeLayer) {
					out.data[o] = hitCol.r;
					out.data[o + 1] = hitCol.g;
					out.data[o + 2] = hitCol.b;
					out.data[o + 3] = clampByte(255 * mix);
				} else if (forceCrisp) {
					out.data[o] = hitCol.r;
					out.data[o + 1] = hitCol.g;
					out.data[o + 2] = hitCol.b;
					out.data[o + 3] = 255;
				} else if (options.snap_to_palette && options.palette_rgb?.length > 0) {
					const blended = {
						r: clampByte(src.data[o] * (1 - mix) + hitCol.r * mix),
						g: clampByte(src.data[o + 1] * (1 - mix) + hitCol.g * mix),
						b: clampByte(src.data[o + 2] * (1 - mix) + hitCol.b * mix),
					};
					const target = src.data[o + 3] === 0 ? hitCol : blended;
					const hit = findNearestColorIndex(target, options.palette_rgb);
					const c = options.palette_rgb[hit.index];
					out.data[o] = c.r;
					out.data[o + 1] = c.g;
					out.data[o + 2] = c.b;
					out.data[o + 3] = 255;
				} else {
					const baseA = src.data[o + 3];
					if (baseA === 0) {
						out.data[o] = hitCol.r;
						out.data[o + 1] = hitCol.g;
						out.data[o + 2] = hitCol.b;
						out.data[o + 3] = clampByte(255 * mix);
					} else {
						out.data[o] = clampByte(src.data[o] * (1 - mix) + hitCol.r * mix);
						out.data[o + 1] = clampByte(src.data[o + 1] * (1 - mix) + hitCol.g * mix);
						out.data[o + 2] = clampByte(src.data[o + 2] * (1 - mix) + hitCol.b * mix);
						out.data[o + 3] = baseA;
					}
				}
			}
		}
	}

	return PNG.sync.write(out);
}

/**
 * Generates a selective outline (sel-out): edges bordering transparency or region edge
 * are darkened toward the pixel's hue-shifted shadow color rather than flat pure black.
 */
export function applySelectiveOutline(srcPngBuffer, regionMask, options = {}) {
	const src = PNG.sync.read(srcPngBuffer);
	const w = src.width, h = src.height;
	const out = new PNG({ width: w, height: h });
	src.data.copy(out.data);

	const place = options.place || 'color_edges'; // 'inside' | 'outside' | 'color_edges'
	const darkness = options.darkness ?? 0.45;
	const edgeThreshold = options.edge_threshold ?? 45;
	const diag = !!options.eight_connected;
	const dirs = diag
		? [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]
		: [[-1, 0], [1, 0], [0, -1], [0, 1]];

	const inMask = (x, y) => {
		if (x < 0 || y < 0 || x >= w || y >= h) return false;
		if (!regionMask) return true;
		return regionMask[y * w + x] === 1;
	};

	const darkenHueShift = (r, g, b) => {
		const ok = rgbToOklch(r, g, b);
		const nL = Math.max(0.08, ok.L * (1 - darkness));
		const isWarm = ok.H >= 45 && ok.H < 115;
		const targetH = isWarm ? 32 : 356;
		let dH = ((targetH - ok.H + 540) % 360) - 180;
		const nH = (ok.H + Math.sign(dH) * Math.min(Math.abs(dH), 14) + 360) % 360;
		return oklchToRgb(nL, Math.min(ok.C * 0.92, nL * 0.42), nH);
	};

	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (!inMask(x, y)) continue;
			const o = (y * w + x) * 4;
			const a = src.data[o + 3];
			if (place === 'color_edges' && a > 0) {
				// Only darken interior transitions where painted colors differ significantly (never box every UV edge!)
				const sr = src.data[o], sg = src.data[o + 1], sb = src.data[o + 2];
				const sLum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
				let isColorEdge = false;
				for (const [dx, dy] of dirs) {
					const nx = x + dx, ny = y + dy;
					if (!inMask(nx, ny)) continue;
					const no = (ny * w + nx) * 4;
					if (src.data[no + 3] === 0) continue;
					const nr = src.data[no], ng = src.data[no + 1], nb = src.data[no + 2];
					const dist = Math.hypot(sr - nr, sg - ng, sb - nb);
					const nLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
					if (dist > edgeThreshold && sLum <= nLum) {
						isColorEdge = true;
						break;
					}
				}
				if (isColorEdge) {
					const c = darkenHueShift(sr, sg, sb);
					out.data[o] = c.r;
					out.data[o + 1] = c.g;
					out.data[o + 2] = c.b;
				}
			} else if (place === 'inside' && a > 0) {
				let isEdge = false;
				for (const [dx, dy] of dirs) {
					const nx = x + dx, ny = y + dy;
					if (!inMask(nx, ny) || src.data[(ny * w + nx) * 4 + 3] === 0) {
						isEdge = true;
						break;
					}
				}
				if (isEdge) {
					const c = darkenHueShift(src.data[o], src.data[o + 1], src.data[o + 2]);
					out.data[o] = c.r;
					out.data[o + 1] = c.g;
					out.data[o + 2] = c.b;
				}
			} else if (place === 'outside' && a === 0) {
				let nr = 0, ng = 0, nb = 0, cnt = 0;
				for (const [dx, dy] of dirs) {
					const nx = x + dx, ny = y + dy;
					if (nx >= 0 && ny >= 0 && nx < w && ny < h) {
						const no = (ny * w + nx) * 4;
						if (src.data[no + 3] > 0) {
							nr += src.data[no]; ng += src.data[no + 1]; nb += src.data[no + 2]; cnt++;
						}
					}
				}
				if (cnt > 0) {
					const c = darkenHueShift(nr / cnt, ng / cnt, nb / cnt);
					out.data[o] = c.r;
					out.data[o + 1] = c.g;
					out.data[o + 2] = c.b;
					out.data[o + 3] = 255;
				}
			}
		}
	}

	return PNG.sync.write(out);
}

/**
 * Restrained pixel-art manual anti-aliasing pass:
 * Softens interior 90° L-corner stairstep jaggies where a pixel belonging to a cluster (>=2)
 * contrasts sharply against two matching orthogonal neighbors, without blurring tiny 1px studs,
 * eye glints (L > 0.88), or deep pupils (L < 0.08).
 */
export function applyManualAA(srcPngBuffer, regionFaces, options = {}) {
	const src = PNG.sync.read(srcPngBuffer);
	const w = src.width, h = src.height;
	const out = new PNG({ width: w, height: h });
	src.data.copy(out.data);

	const threshold = options.threshold ?? 42;
	const matchTol = options.match_tolerance ?? 22;
	const strength = Math.max(0.05, Math.min(0.65, options.strength ?? 0.36));

	const pxAt = (x, y) => {
		const o = (y * w + x) * 4;
		return [src.data[o], src.data[o + 1], src.data[o + 2], src.data[o + 3]];
	};
	const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
	const lum = (a) => (0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2]) / 255;

	const corners = [
		[[-1, 0], [0, -1]],
		[[1, 0], [0, -1]],
		[[-1, 0], [0, 1]],
		[[1, 0], [0, 1]],
	];

	for (const face of regionFaces) {
		const { x: rx, y: ry, w: rw, h: rh } = face.rect;
		if (rw < 4 || rh < 4) continue;
		for (let ly = 1; ly < rh - 1; ly++) {
			for (let lx = 1; lx < rw - 1; lx++) {
				const px = rx + lx, py = ry + ly;
				if (px < 1 || py < 1 || px >= w - 1 || py >= h - 1) continue;
				const p = pxAt(px, py);
				if (p[3] === 0) continue;
				const pLum = lum(p);
				if (pLum > 0.88 || pLum < 0.08) continue;

				// Only AA pixels that belong to a cluster (>=2 pixels of similar tone in 4-neighbors)
				let sameNbrs = 0;
				const ortho = [pxAt(px - 1, py), pxAt(px + 1, py), pxAt(px, py - 1), pxAt(px, py + 1)];
				for (const q of ortho) {
					if (q[3] > 0 && dist(p, q) < 20) sameNbrs++;
				}
				if (sameNbrs < 1) continue;

				for (const [[dx1, dy1], [dx2, dy2]] of corners) {
					const a = pxAt(px + dx1, py + dy1);
					const b = pxAt(px + dx2, py + dy2);
					if (a[3] === 0 || b[3] === 0) continue;
					if (dist(a, b) < matchTol && dist(p, a) > threshold && dist(p, b) > threshold) {
						const o = (py * w + px) * 4;
						const tr = (a[0] + b[0]) * 0.5;
						const tg = (a[1] + b[1]) * 0.5;
						const tb = (a[2] + b[2]) * 0.5;
						out.data[o] = clampByte(p[0] * (1 - strength) + tr * strength);
						out.data[o + 1] = clampByte(p[1] * (1 - strength) + tg * strength);
						out.data[o + 2] = clampByte(p[2] * (1 - strength) + tb * strength);
						break;
					}
				}
			}
		}
	}

	return PNG.sync.write(out);
}

/**
 * Snaps opaque pixels inside regionFaces (or full canvas) strictly to their nearest
 * perceptual color in paletteRgb — eliminates airbrush haze and locks F&A-crisp clusters.
 */
export function quantizeToPalette(srcPngBuffer, paletteRgb, regionFaces = null, options = {}) {
	if (!paletteRgb || paletteRgb.length === 0) return srcPngBuffer;
	const src = PNG.sync.read(srcPngBuffer);
	const w = src.width, h = src.height;
	const out = new PNG({ width: w, height: h });
	src.data.copy(out.data);
	const preserveHighContrast = options.preserve_high_contrast !== false;

	const snapPixel = (o) => {
		const a = out.data[o + 3];
		if (a === 0) return;
		const r = out.data[o], g = out.data[o + 1], b = out.data[o + 2];
		if (preserveHighContrast) {
			const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
			if (lum > 0.93 || lum < 0.06) return;
		}
		const hit = findNearestColorIndex({ r, g, b }, paletteRgb);
		const c = paletteRgb[hit.index];
		out.data[o] = c.r;
		out.data[o + 1] = c.g;
		out.data[o + 2] = c.b;
		out.data[o + 3] = 255;
	};

	if (regionFaces && regionFaces.length > 0) {
		for (const face of regionFaces) {
			for (let ly = 0; ly < face.rect.h; ly++) {
				const py = face.rect.y + ly;
				if (py < 0 || py >= h) continue;
				for (let lx = 0; lx < face.rect.w; lx++) {
					const px = face.rect.x + lx;
					if (px < 0 || px >= w) continue;
					snapPixel((py * w + px) * 4);
				}
			}
		}
	} else {
		for (let i = 0; i < w * h; i++) snapPixel(i * 4);
	}

	return PNG.sync.write(out);
}
