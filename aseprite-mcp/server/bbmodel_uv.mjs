import fs from 'node:fs';

// Blockbench Format.euler_order defaults to 'ZYX' for Bedrock entities
function eulerZYXToMat3(rxDeg, ryDeg, rzDeg) {
	const x = (rxDeg * Math.PI) / 180;
	const y = (ryDeg * Math.PI) / 180;
	const z = (rzDeg * Math.PI) / 180;
	const cx = Math.cos(x), sx = Math.sin(x);
	const cy = Math.cos(y), sy = Math.sin(y);
	const cz = Math.cos(z), sz = Math.sin(z);
	// Intrinsic ZYX = Rz * Ry * Rx (matches Three.js Euler order 'ZYX')
	// Row-major 3x3
	return [
		cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx,
		sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx,
		-sy,     cy * sx,                cy * cx,
	];
}

function mulMat3(a, b) {
	const out = new Array(9);
	for (let r = 0; r < 3; r++) {
		for (let c = 0; c < 3; c++) {
			out[r * 3 + c] =
				a[r * 3 + 0] * b[0 * 3 + c] +
				a[r * 3 + 1] * b[1 * 3 + c] +
				a[r * 3 + 2] * b[2 * 3 + c];
		}
	}
	return out;
}

function mulMat4(a, b) {
	const out = new Array(16);
	for (let r = 0; r < 4; r++) {
		for (let c = 0; c < 4; c++) {
			out[r * 4 + c] =
				a[r * 4 + 0] * b[0 * 4 + c] +
				a[r * 4 + 1] * b[1 * 4 + c] +
				a[r * 4 + 2] * b[2 * 4 + c] +
				a[r * 4 + 3] * b[3 * 4 + c];
		}
	}
	return out;
}

function identityMat4() {
	return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

function transformAboutPivotMat4(pivot, rotDeg) {
	const m = eulerZYXToMat3(rotDeg[0] || 0, rotDeg[1] || 0, rotDeg[2] || 0);
	const px = pivot[0] || 0, py = pivot[1] || 0, pz = pivot[2] || 0;
	// T(p) * R * T(-p)
	const tx = px - (m[0] * px + m[1] * py + m[2] * pz);
	const ty = py - (m[3] * px + m[4] * py + m[5] * pz);
	const tz = pz - (m[6] * px + m[7] * py + m[8] * pz);
	return [
		m[0], m[1], m[2], tx,
		m[3], m[4], m[5], ty,
		m[6], m[7], m[8], tz,
		0,    0,    0,    1,
	];
}

function applyMat4Point(m, p) {
	return [
		m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
		m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
		m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
	];
}

function applyMat4Dir(m, v) {
	const x = m[0] * v[0] + m[1] * v[1] + m[2] * v[2];
	const y = m[4] * v[0] + m[5] * v[1] + m[6] * v[2];
	const z = m[8] * v[0] + m[9] * v[1] + m[10] * v[2];
	const len = Math.hypot(x, y, z) || 1;
	return [x / len, y / len, z / len];
}

function invertRigidMat4(m) {
	// Transpose upper-left 3x3, negate rotated translation
	const r00 = m[0], r01 = m[4], r02 = m[8];
	const r10 = m[1], r11 = m[5], r12 = m[9];
	const r20 = m[2], r21 = m[6], r22 = m[10];
	const tx = m[3], ty = m[7], tz = m[11];
	return [
		r00, r01, r02, -(r00 * tx + r01 * ty + r02 * tz),
		r10, r11, r12, -(r10 * tx + r11 * ty + r12 * tz),
		r20, r21, r22, -(r20 * tx + r21 * ty + r22 * tz),
		0, 0, 0, 1,
	];
}

function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vecDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vecCross(a, b) {
	return [
		a[1] * b[2] - a[2] * b[1],
		a[2] * b[0] - a[0] * b[2],
		a[0] * b[1] - a[1] * b[0],
	];
}
function vecNormalize(v) {
	const l = Math.hypot(v[0], v[1], v[2]) || 1;
	return [v[0] / l, v[1] / l, v[2] / l];
}

function cardinalLabel(v) {
	const ax = Math.abs(v[0]), ay = Math.abs(v[1]), az = Math.abs(v[2]);
	if (ay >= ax && ay >= az) return v[1] >= 0 ? 'up' : 'down';
	if (az >= ax && az >= ay) return v[2] >= 0 ? 'south' : 'north';
	return v[0] >= 0 ? 'east' : 'west';
}

function arrowLabel(v) {
	const ax = Math.abs(v[0]), ay = Math.abs(v[1]), az = Math.abs(v[2]);
	if (ay >= ax && ay >= az) return v[1] >= 0 ? '+Y' : '-Y';
	if (az >= ax && az >= ay) return v[2] >= 0 ? '+Z' : '-Z';
	return v[0] >= 0 ? '+X' : '-X';
}

// Local-space quad corners [v0, v1, v2, v3] matching blockbench-src/js/util/three_custom.js
function getFaceCorners(from, to, faceDir) {
	const [x0, y0, z0] = from;
	const [x1, y1, z1] = to;
	switch (faceDir) {
		case 'east':  return [[x1, y1, z1], [x1, y1, z0], [x1, y0, z1], [x1, y0, z0]];
		case 'west':  return [[x0, y1, z0], [x0, y1, z1], [x0, y0, z0], [x0, y0, z1]];
		case 'up':    return [[x0, y1, z0], [x1, y1, z0], [x0, y1, z1], [x1, y1, z1]];
		case 'down':  return [[x0, y0, z1], [x1, y0, z1], [x0, y0, z0], [x1, y0, z0]];
		case 'south': return [[x0, y1, z1], [x1, y1, z1], [x0, y0, z1], [x1, y0, z1]];
		case 'north': return [[x1, y1, z0], [x0, y1, z0], [x1, y0, z0], [x0, y0, z0]];
		default: throw new Error(`Unknown face direction: ${faceDir}`);
	}
}

const LOCAL_NORMALS = {
	east: [1, 0, 0],
	west: [-1, 0, 0],
	up: [0, 1, 0],
	down: [0, -1, 0],
	south: [0, 0, 1],
	north: [0, 0, -1],
};

// Exact Blockbench box_uv layout matching blockbench-src/js/outliner/types/cube.js:1306-1352
function computeBoxUvFaces(cube) {
	const eps = 0.001;
	const sx = Math.floor(Math.abs(cube.to[0] - cube.from[0]) + eps);
	const sy = Math.floor(Math.abs(cube.to[1] - cube.from[1]) + eps);
	const sz = Math.floor(Math.abs(cube.to[2] - cube.from[2]) + eps);
	const uo = cube.uv_offset || [0, 0];

	const list = [
		{ face: 'east',  from: [0, sz],             size: [sz, sy] },
		{ face: 'west',  from: [sz + sx, sz],       size: [sz, sy] },
		{ face: 'up',    from: [sz + sx, sz],       size: [-sx, -sz] },
		{ face: 'down',  from: [sz + sx * 2, 0],    size: [-sx, sz] },
		{ face: 'south', from: [sz * 2 + sx, sz],   size: [sx, sy] },
		{ face: 'north', from: [sz, sz],            size: [sx, sy] },
	];

	if (cube.mirror_uv) {
		for (const f of list) {
			f.from[0] += f.size[0];
			f.size[0] *= -1;
		}
		const tmpFrom = list[0].from.slice();
		const tmpSize = list[0].size.slice();
		list[0].from = list[1].from.slice();
		list[0].size = list[1].size.slice();
		list[1].from = tmpFrom;
		list[1].size = tmpSize;
	}

	const out = {};
	for (const f of list) {
		out[f.face] = [
			f.from[0] + uo[0],
			f.from[1] + uo[1],
			f.from[0] + f.size[0] + uo[0],
			f.from[1] + f.size[1] + uo[1],
		];
	}
	return out;
}

function getMirrorPairName(name) {
	if (!name) return null;
	const rules = [
		[/^left([A-Z_]|$)/, 'right$1'],
		[/^right([A-Z_]|$)/, 'left$1'],
		[/^l_/, 'r_'],
		[/^r_/, 'l_'],
		[/_l$/, '_r'],
		[/_r$/, '_l'],
		[/Left/, 'Right'],
		[/Right/, 'Left'],
		[/_left/i, '_right'],
		[/_right/i, '_left'],
		[/^L([A-Z])/, 'R$1'],
		[/^R([A-Z])/, 'L$1'],
		[/([a-z])L$/, '$1R'],
		[/([a-z])R$/, '$1L'],
	];
	for (const [re, rep] of rules) {
		if (re.test(name)) {
			const swapped = name.replace(re, rep);
			if (swapped !== name) return swapped;
		}
	}
	return null;
}

export function extractTextureFromBbmodel(bbmodel, textureTarget = null) {
	const textures = bbmodel.textures || [];
	if (textures.length === 0) return null;
	const tex = textureTarget
		? textures.find((t) => t.uuid === textureTarget || t.name === textureTarget || String(t.id) === String(textureTarget))
		: textures[0];
	if (!tex) return null;
	let base64 = null;
	if (typeof tex.source === 'string' && tex.source.startsWith('data:image/png;base64,')) {
		base64 = tex.source.slice('data:image/png;base64,'.length);
	}
	return {
		uuid: tex.uuid,
		name: tex.name,
		id: tex.id,
		width: tex.width || bbmodel.resolution?.width || 64,
		height: tex.height || bbmodel.resolution?.height || 64,
		uv_width: tex.uv_width || bbmodel.resolution?.width || 64,
		uv_height: tex.uv_height || bbmodel.resolution?.height || 64,
		base64,
	};
}

export function parseBbmodel(bbmodelPath, options = {}) {
	const raw = JSON.parse(fs.readFileSync(bbmodelPath, 'utf8'));
	return buildUvManifestFromObject(raw, { ...options, bbmodel_path: bbmodelPath });
}

export function buildUvManifestFromObject(bb, options = {}) {
	const texInfo = extractTextureFromBbmodel(bb, options.texture_target);
	const uvW = options.uv_width || bb.resolution?.width || texInfo?.uv_width || 64;
	const uvH = options.uv_height || bb.resolution?.height || texInfo?.uv_height || 64;
	const texW = options.texture_width || texInfo?.width || uvW;
	const texH = options.texture_height || texInfo?.height || uvH;
	const scaleX = texW / uvW;
	const scaleY = texH / uvH;

	const elementsByUuid = new Map();
	for (const el of bb.elements || []) {
		elementsByUuid.set(el.uuid, el);
	}

	const bones = [];
	const cubes = [];
	const faces = [];

	function walkOutliner(nodes, parentBonePath, parentMat) {
		for (const node of nodes || []) {
			if (typeof node === 'string') {
				const el = elementsByUuid.get(node);
				if (!el || (el.type && el.type !== 'cube')) continue;
				if (el.visibility === false && options.include_hidden !== true) continue;

				const cubeOrigin = el.origin || [0, 0, 0];
				const cubeRot = el.rotation || [0, 0, 0];
				const cubeLocalMat = transformAboutPivotMat4(cubeOrigin, cubeRot);
				const cubeWorldMat = mulMat4(parentMat, cubeLocalMat);
				const cubeInvWorldMat = invertRigidMat4(cubeWorldMat);

				const inf = Number(el.inflate) || 0;
				const from = [el.from[0] - inf, el.from[1] - inf, el.from[2] - inf];
				const to = [el.to[0] + inf, el.to[1] + inf, el.to[2] + inf];

				const isBoxUv = el.box_uv !== undefined ? !!el.box_uv : !!bb.meta?.box_uv;
				const boxUvMap = isBoxUv ? computeBoxUvFaces(el) : null;
				const boneName = parentBonePath.length > 0 ? parentBonePath[parentBonePath.length - 1] : 'root';

				const cubeEntry = {
					uuid: el.uuid,
					name: el.name || 'cube',
					bone: boneName,
					bone_path: parentBonePath.join('/'),
					box_uv: isBoxUv,
					mirror_uv: !!el.mirror_uv,
					from,
					to,
					origin: cubeOrigin,
					rotation: cubeRot,
					world_matrix: cubeWorldMat,
					inv_world_matrix: cubeInvWorldMat,
					world_center: applyMat4Point(cubeWorldMat, [
						(from[0] + to[0]) * 0.5,
						(from[1] + to[1]) * 0.5,
						(from[2] + to[2]) * 0.5,
					]),
					faces: [],
				};
				cubes.push(cubeEntry);

				for (const faceDir of ['north', 'south', 'east', 'west', 'up', 'down']) {
					const faceObj = el.faces?.[faceDir];
					if (faceObj && faceObj.texture === null) continue;
					const uv = isBoxUv ? boxUvMap[faceDir] : faceObj?.uv;
					if (!Array.isArray(uv) || uv.length !== 4) continue;

					const u0 = uv[0] * scaleX;
					const v0 = uv[1] * scaleY;
					const u1 = uv[2] * scaleX;
					const v1 = uv[3] * scaleY;

					const rx = Math.floor(Math.min(u0, u1) + 1e-4);
					const ry = Math.floor(Math.min(v0, v1) + 1e-4);
					const rx2 = Math.ceil(Math.max(u0, u1) - 1e-4);
					const ry2 = Math.ceil(Math.max(v0, v1) - 1e-4);
					const rw = Math.max(0, rx2 - rx);
					const rh = Math.max(0, ry2 - ry);
					if (rw <= 0 || rh <= 0) continue;

					// Map UV corners [v0(0,0), v1(1,0), v2(0,1), v3(1,1)] after face.rotation
					const localCorners = getFaceCorners(from, to, faceDir);
					const worldCorners = localCorners.map((c) => applyMat4Point(cubeWorldMat, c));
					const worldNormal = applyMat4Dir(cubeWorldMat, LOCAL_NORMALS[faceDir]);

					// Which worldCorner sits at uv=(u0,v0), (u1,v0), (u0,v1), (u1,v1)
					const cornerOrder = [0, 1, 2, 3];
					let rot = Number(faceObj?.rotation) || 0;
					while (rot > 0) {
						// In cube.js:1408, rotating UV shifts arr[0]=arr[2], arr[2]=arr[3], arr[3]=arr[1], arr[1]=old[0]
						const a = cornerOrder[0];
						cornerOrder[0] = cornerOrder[2];
						cornerOrder[2] = cornerOrder[3];
						cornerOrder[3] = cornerOrder[1];
						cornerOrder[1] = a;
						rot -= 90;
					}
					// In texture-space normalized (tx,ty) from min->max rect:
					const du = u1 - u0;
					const dv = v1 - v0;
					const cornerByUv = [
						{ uv: [u0, v0], p: worldCorners[cornerOrder[0]] },
						{ uv: [u1, v0], p: worldCorners[cornerOrder[1]] },
						{ uv: [u0, v1], p: worldCorners[cornerOrder[2]] },
						{ uv: [u1, v1], p: worldCorners[cornerOrder[3]] },
					];
					const pickCorner = (tu, tv) => cornerByUv.find((c) => c.uv[0] === tu && c.uv[1] === tv)?.p || worldCorners[0];
					const minU = Math.min(u0, u1), maxU = Math.max(u0, u1);
					const minV = Math.min(v0, v1), maxV = Math.max(v0, v1);
					const pTL = pickCorner(minU, minV);
					const pTR = pickCorner(maxU, minV);
					const pBL = pickCorner(minU, maxV);
					const pBR = pickCorner(maxU, maxV);

					// Determine which direction in local pixel space goes WORLD UP
					const rightVec = vecNormalize(vecSub(pTR, pTL));
					const downVec = vecNormalize(vecSub(pBL, pTL));
					const upAxis =
						Math.abs(downVec[1]) >= Math.abs(rightVec[1])
							? (downVec[1] < 0 ? '-Y' : '+Y')
							: (rightVec[1] > 0 ? '+X' : '-X');

					const faceEntry = {
						id: `${cubeEntry.name}:${faceDir}`,
						cube: cubeEntry.name,
						cube_uuid: el.uuid,
						bone: boneName,
						bone_path: parentBonePath.join('/'),
						face: faceDir,
						uv_raw: uv,
						rect: { x: rx, y: ry, w: rw, h: rh },
						mirrored: !!el.mirror_uv,
						flip_u: du < 0,
						flip_v: dv < 0,
						rotation: Number(faceObj?.rotation) || 0,
						corners_world: { tl: pTL, tr: pTR, bl: pBL, br: pBR },
						world_center: [
							(pTL[0] + pTR[0] + pBL[0] + pBR[0]) * 0.25,
							(pTL[1] + pTR[1] + pBL[1] + pBR[1]) * 0.25,
							(pTL[2] + pTR[2] + pBL[2] + pBR[2]) * 0.25,
						],
						world_normal: worldNormal,
						world_normal_label: cardinalLabel(worldNormal),
						right_dir_label: arrowLabel(rightVec),
						down_dir_label: arrowLabel(downVec),
						up_axis: upAxis,
					};
					faces.push(faceEntry);
					cubeEntry.faces.push(faceEntry.id);
				}
			} else if (node && typeof node === 'object') {
				const boneName = node.name || 'bone';
				const boneOrigin = node.origin || [0, 0, 0];
				const boneRot = node.rotation || [0, 0, 0];
				const boneLocalMat = transformAboutPivotMat4(boneOrigin, boneRot);
				const boneWorldMat = mulMat4(parentMat, boneLocalMat);
				const pathHere = [...parentBonePath, boneName];
				bones.push({
					uuid: node.uuid,
					name: boneName,
					path: pathHere.join('/'),
					parent: parentBonePath.length ? parentBonePath[parentBonePath.length - 1] : null,
					origin: boneOrigin,
					rotation: boneRot,
					mirror_uv: !!node.mirror_uv,
				});
				walkOutliner(node.children || [], pathHere, boneWorldMat);
			}
		}
	}

	walkOutliner(bb.outliner || [], [], identityMat4());

	// Compute bilateral symmetry mirror pairs (face-level)
	const facesById = new Map(faces.map((f) => [f.id, f]));
	for (const f of faces) {
		const pairCubeName = getMirrorPairName(f.cube);
		const flippedDir = f.face === 'east' ? 'west' : f.face === 'west' ? 'east' : f.face;
		let partner = null;
		if (pairCubeName && facesById.has(`${pairCubeName}:${flippedDir}`)) {
			partner = `${pairCubeName}:${flippedDir}`;
		} else {
			// Check paired bone with same face/cube position
			const pairBone = getMirrorPairName(f.bone);
			if (pairBone) {
				const cand = faces.find(
					(o) =>
						o.bone === pairBone &&
						o.face === flippedDir &&
						o.rect.w === f.rect.w &&
						o.rect.h === f.rect.h &&
						Math.abs(o.world_center[0] + f.world_center[0]) < 1.5 &&
						Math.abs(o.world_center[1] - f.world_center[1]) < 1.5 &&
						Math.abs(o.world_center[2] - f.world_center[2]) < 1.5
				);
				if (cand) partner = cand.id;
			}
		}
		if (!partner && (f.face === 'east' || f.face === 'west')) {
			// Centered bone/cube left/right side pair
			const sameCubeOther = `${f.cube}:${flippedDir}`;
			if (facesById.has(sameCubeOther) && Math.abs(facesById.get(sameCubeOther).world_center[0] + f.world_center[0]) < 1.5) {
				partner = sameCubeOther;
			}
		}
		f.mirror_pair = partner;
	}

	// Compute world AABB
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
		minX = minY = minZ = 0; maxX = maxY = maxZ = 16;
	}

	// Audit UV overlap / out-of-bounds
	const ownerMap = new Int32Array(texW * texH).fill(-1);
	let oobFaces = 0;
	let overlappingPixels = 0;
	const overlappingPairs = new Set();
	faces.forEach((f, idx) => {
		const { x, y, w, h } = f.rect;
		if (x < 0 || y < 0 || x + w > texW || y + h > texH) oobFaces++;
		for (let py = Math.max(0, y); py < Math.min(texH, y + h); py++) {
			for (let px = Math.max(0, x); px < Math.min(texW, x + w); px++) {
				const k = py * texW + px;
				if (ownerMap[k] !== -1 && ownerMap[k] !== idx) {
					overlappingPixels++;
					const other = faces[ownerMap[k]];
					if (overlappingPairs.size < 25) overlappingPairs.add(`${other.id} <-> ${f.id}`);
				} else {
					ownerMap[k] = idx;
				}
			}
		}
	});

	return {
		bbmodel_path: options.bbmodel_path || null,
		model_name: bb.name || bb.model_identifier || 'model',
		model_identifier: bb.model_identifier || '',
		box_uv: !!bb.meta?.box_uv,
		uv_width: uvW,
		uv_height: uvH,
		texture_width: texW,
		texture_height: texH,
		scale: [scaleX, scaleY],
		bounds: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
		texture_meta: texInfo ? { uuid: texInfo.uuid, name: texInfo.name, id: texInfo.id } : null,
		bones,
		cubes: cubes.map(({ inv_world_matrix, world_matrix, ...rest }) => rest),
		cubes_full: cubes,
		faces,
		uv_audit: {
			total_faces: faces.length,
			out_of_bounds_faces: oobFaces,
			overlapping_pixels: overlappingPixels,
			overlapping_pairs: [...overlappingPairs],
		},
	};
}

export function sampleFaceWorldPos(face, lx, ly) {
	const u = (lx + 0.5) / Math.max(1, face.rect.w);
	const v = (ly + 0.5) / Math.max(1, face.rect.h);
	const { tl, tr, bl, br } = face.corners_world;
	return [
		tl[0] * (1 - u) * (1 - v) + tr[0] * u * (1 - v) + bl[0] * (1 - u) * v + br[0] * u * v,
		tl[1] * (1 - u) * (1 - v) + tr[1] * u * (1 - v) + bl[1] * (1 - u) * v + br[1] * u * v,
		tl[2] * (1 - u) * (1 - v) + tr[2] * u * (1 - v) + bl[2] * (1 - u) * v + br[2] * u * v,
	];
}

function globToRegExp(pat) {
	const escaped = pat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
	return new RegExp(`^${escaped}$`, 'i');
}

function matchSingleSelector(selector, manifest) {
	const s = String(selector).trim();
	const w = manifest.texture_width;
	const h = manifest.texture_height;
	if (!s || s === 'all') {
		return { rects: [{ x: 0, y: 0, w, h }], faces: manifest.faces.slice() };
	}
	if (s === 'mapped') {
		return { rects: manifest.faces.map((f) => ({ ...f.rect })), faces: manifest.faces.slice() };
	}
	if (s === 'unused') {
		const used = new Uint8Array(w * h);
		for (const f of manifest.faces) {
			for (let py = Math.max(0, f.rect.y); py < Math.min(h, f.rect.y + f.rect.h); py++) {
				for (let px = Math.max(0, f.rect.x); px < Math.min(w, f.rect.x + f.rect.w); px++) {
					used[py * w + px] = 1;
				}
			}
		}
		const rects = [];
		for (let py = 0; py < h; py++) {
			let runStart = -1;
			for (let px = 0; px <= w; px++) {
				const isFree = px < w && !used[py * w + px];
				if (isFree && runStart < 0) runStart = px;
				else if (!isFree && runStart >= 0) {
					rects.push({ x: runStart, y: py, w: px - runStart, h: 1 });
					runStart = -1;
				}
			}
		}
		return { rects, faces: [] };
	}
	if (s.startsWith('rect:')) {
		const parts = s.slice(5).split(',').map((n) => Math.round(Number(n)));
		if (parts.length !== 4 || parts.some(Number.isNaN)) throw new Error(`Invalid rect selector: ${s}`);
		return { rects: [{ x: parts[0], y: parts[1], w: parts[2], h: parts[3] }], faces: [] };
	}
	if (s.startsWith('bone:')) {
		const pat = s.slice(5);
		const hasWild = pat.includes('*');
		const re = hasWild ? globToRegExp(pat) : null;
		const base = pat.toLowerCase();
		const matched = manifest.faces.filter((f) => {
			if (hasWild) {
				const segs = f.bone_path.split('/');
				return segs.some((seg) => re.test(seg));
			}
			return f.bone.toLowerCase() === base;
		});
		return { rects: matched.map((f) => ({ ...f.rect })), faces: matched };
	}
	if (s.startsWith('cube:')) {
		const pat = s.slice(5);
		const hasWild = pat.includes('*');
		const re = hasWild ? globToRegExp(pat) : null;
		const base = pat.toLowerCase();
		const matched = manifest.faces.filter((f) => (hasWild ? re.test(f.cube) : f.cube.toLowerCase() === base));
		return { rects: matched.map((f) => ({ ...f.rect })), faces: matched };
	}
	if (s.startsWith('face:')) {
		const rest = s.slice(5);
		const [target, dir] = rest.split(':').map((v) => v.toLowerCase());
		const matched = manifest.faces.filter((f) => {
			const matchObj = f.cube.toLowerCase() === target || f.bone.toLowerCase() === target || f.id.toLowerCase() === rest.toLowerCase();
			if (!dir) return matchObj;
			return matchObj && f.face === dir;
		});
		return { rects: matched.map((f) => ({ ...f.rect })), faces: matched };
	}
	if (s.startsWith('facing:')) {
		const dir = s.slice(7).toLowerCase();
		const matched = manifest.faces.filter((f) => f.world_normal_label === dir);
		return { rects: matched.map((f) => ({ ...f.rect })), faces: matched };
	}
	// Bare name fallback: match exact face id, cube name, or bone name
	const low = s.toLowerCase();
	const matched = manifest.faces.filter(
		(f) => f.id.toLowerCase() === low || f.cube.toLowerCase() === low || f.bone.toLowerCase() === low
	);
	return { rects: matched.map((f) => ({ ...f.rect })), faces: matched };
}

function rectsToMask(rects, w, h) {
	const mask = new Uint8Array(w * h);
	for (const r of rects) {
		const x0 = Math.max(0, Math.floor(r.x));
		const y0 = Math.max(0, Math.floor(r.y));
		const x1 = Math.min(w, Math.ceil(r.x + r.w));
		const y1 = Math.min(h, Math.ceil(r.y + r.h));
		for (let y = y0; y < y1; y++) {
			for (let x = x0; x < x1; x++) {
				mask[y * w + x] = 1;
			}
		}
	}
	return mask;
}

function maskToRects(mask, w, h) {
	const rects = [];
	for (let y = 0; y < h; y++) {
		let start = -1;
		for (let x = 0; x <= w; x++) {
			const on = x < w && mask[y * w + x] === 1;
			if (on && start < 0) start = x;
			else if (!on && start >= 0) {
				rects.push({ x: start, y, w: x - start, h: 1 });
				start = -1;
			}
		}
	}
	// Coalesce identical horizontal spans vertically
	const merged = [];
	const active = new Map();
	for (const r of rects) {
		const key = `${r.x},${r.w}`;
		const prev = active.get(key);
		if (prev && prev.y + prev.h === r.y) {
			prev.h += 1;
		} else {
			const nr = { ...r };
			merged.push(nr);
			active.set(key, nr);
		}
	}
	return merged;
}

/**
 * Resolves a semantic region spec (string, array, or { include, exclude, expand }) into
 * pixel mask, coalesced rectangles, and matched face metadata.
 */
export function resolveRegion(spec, manifest) {
	const w = manifest.texture_width;
	const h = manifest.texture_height;
	if (!spec) {
		return resolveRegion('all', manifest);
	}
	let includeList = [];
	let excludeList = [];
	let expand = 0;

	if (typeof spec === 'string') {
		includeList = [spec];
	} else if (Array.isArray(spec)) {
		includeList = spec;
	} else if (typeof spec === 'object') {
		includeList = Array.isArray(spec.include) ? spec.include : spec.include ? [spec.include] : ['mapped'];
		excludeList = Array.isArray(spec.exclude) ? spec.exclude : spec.exclude ? [spec.exclude] : [];
		expand = Number(spec.expand) || 0;
	}

	const mask = new Uint8Array(w * h);
	const faceMap = new Map();

	for (const inc of includeList) {
		const res = matchSingleSelector(inc, manifest);
		for (const r of res.rects) {
			const x0 = Math.max(0, Math.floor(r.x));
			const y0 = Math.max(0, Math.floor(r.y));
			const x1 = Math.min(w, Math.ceil(r.x + r.w));
			const y1 = Math.min(h, Math.ceil(r.y + r.h));
			for (let y = y0; y < y1; y++) {
				for (let x = x0; x < x1; x++) mask[y * w + x] = 1;
			}
		}
		for (const f of res.faces) faceMap.set(f.id, f);
	}

	for (const exc of excludeList) {
		const res = matchSingleSelector(exc, manifest);
		for (const r of res.rects) {
			const x0 = Math.max(0, Math.floor(r.x));
			const y0 = Math.max(0, Math.floor(r.y));
			const x1 = Math.min(w, Math.ceil(r.x + r.w));
			const y1 = Math.min(h, Math.ceil(r.y + r.h));
			for (let y = y0; y < y1; y++) {
				for (let x = x0; x < x1; x++) mask[y * w + x] = 0;
			}
		}
		for (const f of res.faces) faceMap.delete(f.id);
	}

	if (expand !== 0) {
		const out = new Uint8Array(w * h);
		const r = Math.abs(Math.round(expand));
		for (let y = 0; y < h; y++) {
			for (let x = 0; x < w; x++) {
				if (expand > 0) {
					let hit = false;
					for (let dy = -r; dy <= r && !hit; dy++) {
						for (let dx = -r; dx <= r && !hit; dx++) {
							const nx = x + dx, ny = y + dy;
							if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx]) hit = true;
						}
					}
					if (hit) out[y * w + x] = 1;
				} else {
					let all = true;
					for (let dy = -r; dy <= r && all; dy++) {
						for (let dx = -r; dx <= r && all; dx++) {
							const nx = x + dx, ny = y + dy;
							if (nx < 0 || nx >= w || ny < 0 || ny >= h || !mask[ny * w + nx]) all = false;
						}
					}
					if (all) out[y * w + x] = 1;
				}
			}
		}
		mask.set(out);
	}

	let pixelCount = 0;
	for (let i = 0; i < mask.length; i++) pixelCount += mask[i];

	return {
		spec,
		mask,
		rects: maskToRects(mask, w, h),
		faces: [...faceMap.values()],
		pixel_count: pixelCount,
	};
}

export function applyTextureToBbmodelFile(bbmodelPath, pngBuffer, outPath = null) {
	const bb = JSON.parse(fs.readFileSync(bbmodelPath, 'utf8'));
	if (!bb.textures) bb.textures = [];
	const dataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;
	if (bb.textures.length === 0) {
		bb.textures.push({
			name: `${bb.name || 'texture'}.png`,
			id: '0',
			uuid: '00000000-0000-4000-8000-000000000001',
			internal: true,
			saved: true,
			keep_size: true,
			uv_width: bb.resolution?.width || 64,
			uv_height: bb.resolution?.height || 64,
			source: dataUrl,
		});
	} else {
		bb.textures[0].source = dataUrl;
		bb.textures[0].internal = true;
		bb.textures[0].keep_size = true;
		if (bb.resolution) {
			bb.textures[0].uv_width = bb.resolution.width;
			bb.textures[0].uv_height = bb.resolution.height;
		}
	}
	const target = outPath || bbmodelPath;
	fs.writeFileSync(target, JSON.stringify(bb, null, 2), 'utf8');
	return { saved: target, bytes: pngBuffer.length };
}
