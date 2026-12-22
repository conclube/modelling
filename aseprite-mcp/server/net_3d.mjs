import { PNG } from 'pngjs';
import { sampleFaceWorldPos } from './bbmodel_uv.mjs';
import { drawText, fillRect, makePng, setPx, strokeRect } from './region_render.mjs';

function sub3(a, b) {
	return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function add3(a, b) {
	return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function scale3(a, s) {
	return [a[0] * s, a[1] * s, a[2] * s];
}
function dot3(a, b) {
	return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross3(a, b) {
	return [
		a[1] * b[2] - a[2] * b[1],
		a[2] * b[0] - a[0] * b[2],
		a[0] * b[1] - a[1] * b[0],
	];
}
function len3(a) {
	return Math.hypot(a[0], a[1], a[2]);
}
function norm3(a) {
	const l = len3(a);
	return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
}
function dist3(a, b) {
	return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function globToRegExp(pat) {
	const escaped = String(pat).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
	return new RegExp(`^${escaped}$`, 'i');
}

function matchCubes(manifest, cubeNames) {
	const list = Array.isArray(cubeNames) ? cubeNames : [cubeNames];
	const allCubeNames = [...new Set(manifest.faces.map((f) => f.cube))];
	const matched = [];
	const seen = new Set();
	for (const raw of list) {
		const pat = String(raw || '').trim();
		if (!pat) continue;
		const re = globToRegExp(pat);
		for (const name of allCubeNames) {
			if (!seen.has(name) && re.test(name)) {
				seen.add(name);
				matched.push(name);
			}
		}
	}
	return matched;
}

function getFaceBorderSegment(face, border) {
	const { tl, tr, bl, br } = face.corners_world;
	let a, b;
	switch (border) {
		case 'left': a = tl; b = bl; break;
		case 'right': a = tr; b = br; break;
		case 'top': a = tl; b = tr; break;
		case 'bottom': a = bl; b = br; break;
		default: throw new Error(`Unknown border: ${border}`);
	}
	return {
		border,
		start: a,
		end: b,
		mid: [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5],
		length: dist3(a, b),
	};
}

function getBorderSamplePts(face, border) {
	const pts = [];
	const { w, h } = face.rect;
	if (border === 'left') {
		for (let ly = 0; ly < h; ly++) pts.push({ i: ly, w: sampleFaceWorldPos(face, 0, ly) });
	} else if (border === 'right') {
		for (let ly = 0; ly < h; ly++) pts.push({ i: ly, w: sampleFaceWorldPos(face, w - 1, ly) });
	} else if (border === 'top') {
		for (let lx = 0; lx < w; lx++) pts.push({ i: lx, w: sampleFaceWorldPos(face, lx, 0) });
	} else {
		for (let lx = 0; lx < w; lx++) pts.push({ i: lx, w: sampleFaceWorldPos(face, lx, h - 1) });
	}
	return pts;
}

function buildCubeObb(faces) {
	if (!faces.length) return null;
	const pts = [];
	for (const f of faces) {
		for (const p of Object.values(f.corners_world)) pts.push(p);
	}
	const ref = faces.find((f) => f.face === 'north') || faces[0];
	const { tl, tr, bl } = ref.corners_world;
	const u = norm3(sub3(tr, tl));
	const vRaw = sub3(bl, tl);
	const w = norm3(cross3(u, vRaw));
	const v = norm3(cross3(w, u));
	if (len3(u) < 0.5 || len3(v) < 0.5 || len3(w) < 0.5) {
		// Degenerate fallback: world AABB
		let minX = Infinity, minY = Infinity, minZ = Infinity;
		let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
		for (const p of pts) {
			if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
			if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
			if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
		}
		return {
			origin: [0, 0, 0],
			axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
			min: [minX, minY, minZ],
			max: [maxX, maxY, maxZ],
		};
	}
	const min = [Infinity, Infinity, Infinity];
	const max = [-Infinity, -Infinity, -Infinity];
	for (const p of pts) {
		const d = sub3(p, tl);
		const pu = dot3(d, u), pv = dot3(d, v), pw = dot3(d, w);
		if (pu < min[0]) min[0] = pu; if (pu > max[0]) max[0] = pu;
		if (pv < min[1]) min[1] = pv; if (pv > max[1]) max[1] = pv;
		if (pw < min[2]) min[2] = pw; if (pw > max[2]) max[2] = pw;
	}
	return { origin: tl, axes: [u, v, w], min, max };
}

function pointInsideObb(p, obb, margin = 0.02) {
	// Skip zero-thickness planes (e.g., cutout mane cards)
	if (obb.max[0] - obb.min[0] < 0.2 || obb.max[1] - obb.min[1] < 0.2 || obb.max[2] - obb.min[2] < 0.2) {
		return false;
	}
	const d = sub3(p, obb.origin);
	for (let i = 0; i < 3; i++) {
		const proj = dot3(d, obb.axes[i]);
		if (proj <= obb.min[i] + margin || proj >= obb.max[i] - margin) return false;
	}
	return true;
}

/**
 * Computes same-cube 3D edge adjacency, cross-cube contact edges, and per-pixel
 * 3D occlusion masks for the requested cubes (or all cubes if omitted).
 */
export function computeCubeAdjacencyAndOcclusion(manifest, cubeNames = null) {
	const facesByCube = new Map();
	for (const f of manifest.faces) {
		if (!facesByCube.has(f.cube_uuid)) facesByCube.set(f.cube_uuid, []);
		facesByCube.get(f.cube_uuid).push(f);
	}

	const obbByCubeUuid = new Map();
	for (const [uuid, fList] of facesByCube) {
		const obb = buildCubeObb(fList);
		if (obb) obbByCubeUuid.set(uuid, obb);
	}

	const targetCubeNames = cubeNames ? matchCubes(manifest, cubeNames) : [...new Set(manifest.faces.map((f) => f.cube))];
	const targetSet = new Set(targetCubeNames);
	const borders = ['left', 'right', 'top', 'bottom'];

	// Precompute border segments for all faces (for cross-cube edge queries)
	const allSegments = manifest.faces.map((f) => ({
		face: f,
		segs: Object.fromEntries(borders.map((b) => [b, getFaceBorderSegment(f, b)])),
	}));

	const cubeReports = [];
	const faceOcclusionMap = new Map();

	for (const cubeName of targetCubeNames) {
		const cFaces = manifest.faces.filter((f) => f.cube === cubeName);
		if (!cFaces.length) continue;
		const faceReports = [];

		for (const fA of cFaces) {
			const sameCubeEdges = [];
			const segsA = borders.map((b) => getFaceBorderSegment(fA, b));

			// Same-cube exact shared 3D edges
			for (const sA of segsA) {
				for (const fB of cFaces) {
					if (fB.id === fA.id) continue;
					for (const bB of borders) {
						const sB = getFaceBorderSegment(fB, bB);
						const dSame = dist3(sA.start, sB.start) + dist3(sA.end, sB.end);
						const dFlip = dist3(sA.start, sB.end) + dist3(sA.end, sB.start);
						const bestPair = Math.min(dSame, dFlip);
						const midD = dist3(sA.mid, sB.mid);
						if (bestPair < 1.1 || midD < 0.35) {
							sameCubeEdges.push({
								border: sA.border,
								touches_face: fB.id,
								touches_border: bB,
								reversed: dFlip < dSame,
							});
						}
					}
				}
			}

			// Cross-cube nearby border contacts
			const crossCubeEdges = [];
			for (const sA of segsA) {
				const ptsA = getBorderSamplePts(fA, sA.border);
				const seenOther = new Set();
				for (const otherEntry of allSegments) {
					const fB = otherEntry.face;
					if (fB.cube_uuid === fA.cube_uuid) continue;
					if (!targetSet.has(fB.cube) && dist3(fA.world_center, fB.world_center) > 28) continue;
					let bestMatch = null;
					let bestDist = Infinity;
					for (const bB of borders) {
						const sB = otherEntry.segs[bB];
						if (dist3(sA.mid, sB.mid) > Math.max(sA.length, sB.length) * 0.8 + 1.25) continue;
						const ptsB = getBorderSamplePts(fB, bB);
						let nearCnt = 0;
						let sumD = 0;
						for (const pa of ptsA) {
							let minD = Infinity;
							for (const pb of ptsB) {
								const d = dist3(pa.w, pb.w);
								if (d < minD) minD = d;
							}
							if (minD < 1.25) {
								nearCnt++;
								sumD += minD;
							}
						}
						if (nearCnt > 0) {
							const avgD = sumD / nearCnt;
							if (avgD < bestDist) {
								bestDist = avgD;
								const dSame = dist3(sA.start, sB.start) + dist3(sA.end, sB.end);
								const dFlip = dist3(sA.start, sB.end) + dist3(sA.end, sB.start);
								bestMatch = {
									border: sA.border,
									touches_face: fB.id,
									touches_border: bB,
									reversed: dFlip < dSame,
									samples: nearCnt,
									dist: Number(avgD.toFixed(2)),
								};
							}
						}
					}
					if (bestMatch && !seenOther.has(`${bestMatch.border}:${bestMatch.touches_face}`)) {
						seenOther.add(`${bestMatch.border}:${bestMatch.touches_face}`);
						crossCubeEdges.push(bestMatch);
					}
				}
			}
			crossCubeEdges.sort((a, b) => a.dist - b.dist);

			// Per-pixel 3D occlusion mask
			const { w, h } = fA.rect;
			const occMask = new Uint8Array(w * h);
			let occCount = 0;
			const probeOffset = scale3(fA.world_normal, 0.28);
			for (let ly = 0; ly < h; ly++) {
				for (let lx = 0; lx < w; lx++) {
					const probe = add3(sampleFaceWorldPos(fA, lx, ly), probeOffset);
					for (const [otherUuid, obb] of obbByCubeUuid) {
						if (otherUuid === fA.cube_uuid) continue;
						if (pointInsideObb(probe, obb, 0.02)) {
							occMask[ly * w + lx] = 1;
							occCount++;
							break;
						}
					}
				}
			}
			const occludedPct = Number(((occCount / Math.max(1, w * h)) * 100).toFixed(1));
			faceOcclusionMap.set(fA.id, { mask: occMask, occluded_pct: occludedPct });

			faceReports.push({
				id: fA.id,
				face: fA.face,
				rect: fA.rect,
				occluded_pct: occludedPct,
				same_cube_edges: sameCubeEdges,
				cross_cube_edges: crossCubeEdges.slice(0, 8),
			});
		}

		cubeReports.push({ cube: cubeName, faces: faceReports });
	}

	return { cubes: cubeReports, faceOcclusionMap };
}

function edgeColorForPair(faceA, faceB) {
	const pair = [faceA, faceB].sort().join(':');
	if (pair === 'east:north') return [56, 224, 240, 255];   // cyan
	if (pair === 'north:west') return [250, 185, 65, 255];   // amber
	if (pair === 'north:up') return [130, 235, 110, 255];    // lime
	if (pair === 'down:north') return [195, 125, 255, 255];  // violet
	if (pair === 'east:south') return [80, 165, 255, 255];   // sky
	if (pair === 'south:west') return [255, 130, 180, 255];  // rose
	return [140, 155, 180, 255];
}

function drawEdgeBar(out, x, y, w, h, border, color, thick = 2) {
	if (border === 'left') fillRect(out, x, y, thick, h, color[0], color[1], color[2], color[3]);
	else if (border === 'right') fillRect(out, x + w - thick, y, thick, h, color[0], color[1], color[2], color[3]);
	else if (border === 'top') fillRect(out, x, y, w, thick, color[0], color[1], color[2], color[3]);
	else if (border === 'bottom') fillRect(out, x, y + h - thick, w, thick, color[0], color[1], color[2], color[3]);
}

/**
 * Renders unfolded T-cross 3D nets at high zoom with pixel gridlines, coordinate ticks,
 * color-coded 3D edge adjacency bars, and crimson hatched occlusion overlays.
 */
export function render3DNetSheet(srcPngBuffer, manifest, cubeNames, options = {}) {
	const src = PNG.sync.read(srcPngBuffer);
	const zoom = Math.max(4, Math.min(32, Math.round(Number(options.zoom) || 12)));
	const showOcclusion = options.show_occlusion !== false;
	const showEdges = options.show_edges !== false;
	const { cubes, faceOcclusionMap } = computeCubeAdjacencyAndOcclusion(manifest, cubeNames);

	const gap = 14;
	const labelH = 14;
	const pad = 18;
	const cubeHeaderH = 22;

	// Compute T-cross layout block for each cube
	const blocks = cubes.map((c) => {
		const byDir = Object.fromEntries(c.faces.map((f) => [f.face, f]));
		const fE = byDir.east, fN = byDir.north, fW = byDir.west, fS = byDir.south, fU = byDir.up, fD = byDir.down;
		const pxW = (f) => (f ? f.rect.w * zoom : 0);
		const pxH = (f) => (f ? f.rect.h * zoom : 0);

		const col0 = Math.max(pxW(fE), zoom * 4);
		const col1 = Math.max(pxW(fN), pxW(fU), pxW(fD), zoom * 4);
		const col2 = Math.max(pxW(fW), zoom * 4);
		const col3 = Math.max(pxW(fS), zoom * 4);

		const row0 = fU ? pxH(fU) + labelH : 0;
		const row1 = Math.max(pxH(fE), pxH(fN), pxH(fW), pxH(fS), zoom * 4) + labelH;
		const row2 = fD ? pxH(fD) + labelH : 0;

		const totalW = col0 + col1 + col2 + col3 + gap * 3 + pad * 2;
		const totalH = cubeHeaderH + row0 + row1 + row2 + (fU ? gap : 0) + (fD ? gap : 0) + pad * 2;

		const slots = [];
		const midY = cubeHeaderH + pad + (fU ? row0 + gap : 0);
		if (fU) slots.push({ f: fU, x: pad + col0 + gap, y: cubeHeaderH + pad + labelH });
		if (fE) slots.push({ f: fE, x: pad, y: midY + labelH });
		if (fN) slots.push({ f: fN, x: pad + col0 + gap, y: midY + labelH });
		if (fW) slots.push({ f: fW, x: pad + col0 + col1 + gap * 2, y: midY + labelH });
		if (fS) slots.push({ f: fS, x: pad + col0 + col1 + col2 + gap * 3, y: midY + labelH });
		if (fD) slots.push({ f: fD, x: pad + col0 + gap, y: midY + row1 + gap + labelH });

		return { cube: c.cube, width: totalW, height: totalH, slots };
	});

	const titleH = 34;
	const outerPad = 16;
	const maxRowW = Math.max(920, ...blocks.map((b) => b.width));
	const placed = [];
	let curX = outerPad, curY = titleH + outerPad, rowH = 0, sheetW = 0;
	for (const b of blocks) {
		if (curX > outerPad && curX + b.width + outerPad > maxRowW * 1.45) {
			curX = outerPad;
			curY += rowH + outerPad;
			rowH = 0;
		}
		placed.push({ b, x: curX, y: curY });
		curX += b.width + outerPad;
		if (curX > sheetW) sheetW = curX;
		if (b.height > rowH) rowH = b.height;
	}
	const sheetH = Math.max(120, curY + rowH + outerPad);
	const out = makePng(Math.max(520, sheetW), sheetH, [18, 20, 27, 255]);

	fillRect(out, 0, 0, out.width, titleH, 24, 28, 38, 255);
	drawText(out, `3D NET INSPECT (${zoom}X)  CYAN:N-E AMBER:N-W LIME:N-U VIOLET:N-D RED:OCC`, 14, 10, [220, 232, 248, 255], 1);

	for (const { b, x: bx, y: by } of placed) {
		fillRect(out, bx, by, b.width, b.height, 26, 29, 38, 255);
		strokeRect(out, bx, by, b.width, b.height, 58, 66, 84, 255, 1);
		drawText(out, `CUBE: ${b.cube}`, bx + pad, by + 8, [242, 212, 128, 255], 1);

		for (const sl of b.slots) {
			const f = sl.f;
			const fx = bx + sl.x;
			const fy = by + sl.y;
			const fw = f.rect.w * zoom;
			const fh = f.rect.h * zoom;
			const occ = faceOcclusionMap.get(f.id);
			const lbl = f.occluded_pct > 0 ? `${f.face} ${f.rect.w}X${f.rect.h} OCC:${f.occluded_pct}%` : `${f.face} ${f.rect.w}X${f.rect.h}`;
			drawText(out, lbl, fx, fy - 11, f.occluded_pct >= 45 ? [255, 120, 120, 255] : [170, 205, 240, 255], 1);

			for (let ly = 0; ly < f.rect.h; ly++) {
				for (let lx = 0; lx < f.rect.w; lx++) {
					const sx = f.rect.x + lx;
					const sy = f.rect.y + ly;
					const so = (sy * src.width + sx) * 4;
					const a = (sx >= 0 && sy >= 0 && sx < src.width && sy < src.height) ? src.data[so + 3] : 0;
					const isOcc = showOcclusion && occ && occ.mask[ly * f.rect.w + lx] === 1;
					const px0 = fx + lx * zoom;
					const py0 = fy + ly * zoom;
					if (a === 0) {
						const chk = ((lx + ly) & 1) ? 54 : 38;
						fillRect(out, px0, py0, zoom, zoom, chk, chk, chk + 4, 255);
					} else {
						fillRect(out, px0, py0, zoom, zoom, src.data[so], src.data[so + 1], src.data[so + 2], 255);
					}
					if (isOcc) {
						for (let zy = 0; zy < zoom; zy++) {
							for (let zx = 0; zx < zoom; zx++) {
								if (((zx + zy) % 6) < 2) setPx(out, px0 + zx, py0 + zy, 235, 55, 65, 165);
							}
						}
					}
					// Subtle 1px pixel gridline
					for (let z = 0; z < zoom; z++) {
						setPx(out, px0 + z, py0, 0, 0, 0, 48);
						setPx(out, px0, py0 + z, 0, 0, 0, 48);
					}
				}
			}

			// Coordinate ticks every 2px on top/left borders
			for (let lx = 0; lx < f.rect.w; lx += 2) {
				if (zoom >= 10) drawText(out, String(lx), fx + lx * zoom + 1, fy + fh + 2, [130, 142, 165, 255], 1);
			}
			for (let ly = 0; ly < f.rect.h; ly += 2) {
				if (zoom >= 10) drawText(out, String(ly), fx - (ly >= 10 ? 9 : 5), fy + ly * zoom + 2, [130, 142, 165, 255], 1);
			}

			strokeRect(out, fx - 1, fy - 1, fw + 2, fh + 2, 85, 96, 118, 255, 1);
			if (showEdges) {
				for (const e of f.same_cube_edges) {
					const partnerFace = e.touches_face.split(':')[1] || '';
					const col = edgeColorForPair(f.face, partnerFace);
					drawEdgeBar(out, fx - 2, fy - 2, fw + 4, fh + 4, e.border, col, 2);
				}
			}
		}
	}

	return {
		pngBuffer: PNG.sync.write(out),
		cubes,
	};
}
