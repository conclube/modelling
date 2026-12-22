import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '../..');

export function getPaletteRoots() {
	return [
		path.join(WORKSPACE_ROOT, 'aseprite-src', 'build', 'bin', 'data', 'extensions'),
		path.join(WORKSPACE_ROOT, 'aseprite-src', 'data', 'extensions'),
	].filter((p) => fs.existsSync(p));
}

export function listBuiltinPalettes() {
	const seen = new Map();
	for (const root of getPaletteRoots()) {
		for (const pack of fs.readdirSync(root, { withFileTypes: true })) {
			if (!pack.isDirectory()) continue;
			const packDir = path.join(root, pack.name);
			for (const entry of fs.readdirSync(packDir, { withFileTypes: true })) {
				if (!entry.isFile() || !/\.(gpl|pal|hex|ase)$/i.test(entry.name)) continue;
				const id = entry.name.replace(/\.[^.]+$/, '').toLowerCase();
				if (seen.has(id)) continue;
				const fullPath = path.join(packDir, entry.name);
				const colors = entry.name.toLowerCase().endsWith('.gpl') ? parseGpl(fullPath).colors.length : null;
				seen.set(id, {
					id,
					name: entry.name.replace(/\.[^.]+$/, ''),
					pack: pack.name,
					file: entry.name,
					path: fullPath,
					color_count: colors,
				});
			}
		}
	}
	return [...seen.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function resolvePalettePath(nameOrPath) {
	if (!nameOrPath) throw new Error('Palette name or path is required');
	if (fs.existsSync(nameOrPath)) return path.resolve(nameOrPath);
	const key = String(nameOrPath).toLowerCase().replace(/\.[^.]+$/, '');
	const list = listBuiltinPalettes();
	const exact = list.find((p) => p.id === key || `${p.pack}/${p.id}`.toLowerCase() === key);
	if (exact) return exact.path;
	const partial = list.find((p) => p.id.includes(key));
	if (partial) return partial.path;
	throw new Error(`Palette "${nameOrPath}" not found. Run ase_palette_list to see built-in palettes.`);
}

export function parseGpl(filePath) {
	const text = fs.readFileSync(filePath, 'utf8');
	const lines = text.split(/\r?\n/);
	let name = path.basename(filePath, path.extname(filePath));
	const colors = [];
	for (const raw of lines) {
		const line = raw.trim();
		if (!line || line.startsWith('#') || line === 'GIMP Palette') continue;
		if (line.startsWith('Name:')) {
			name = line.slice(5).trim();
			continue;
		}
		if (line.startsWith('Columns:')) continue;
		const m = line.match(/^(\d+)\s+(\d+)\s+(\d+)(?:\s+(.*))?$/);
		if (m) {
			const r = Math.min(255, Math.max(0, Number(m[1])));
			const g = Math.min(255, Math.max(0, Number(m[2])));
			const b = Math.min(255, Math.max(0, Number(m[3])));
			colors.push({
				r,
				g,
				b,
				a: 255,
				hex: rgbToHex(r, g, b),
				label: (m[4] || '').trim() || undefined,
			});
		}
	}
	return { name, colors };
}

export function hexToRgb(hex) {
	if (typeof hex === 'object' && hex !== null && typeof hex.r === 'number') {
		return {
			r: clampByte(hex.r),
			g: clampByte(hex.g),
			b: clampByte(hex.b),
			a: hex.a === undefined ? 255 : clampByte(hex.a),
		};
	}
	const clean = String(hex).trim().replace(/^#/, '');
	if (clean.length === 3 || clean.length === 4) {
		const r = parseInt(clean[0] + clean[0], 16);
		const g = parseInt(clean[1] + clean[1], 16);
		const b = parseInt(clean[2] + clean[2], 16);
		const a = clean.length === 4 ? parseInt(clean[3] + clean[3], 16) : 255;
		return { r, g, b, a };
	}
	if (clean.length === 6 || clean.length === 8) {
		return {
			r: parseInt(clean.slice(0, 2), 16),
			g: parseInt(clean.slice(2, 4), 16),
			b: parseInt(clean.slice(4, 6), 16),
			a: clean.length === 8 ? parseInt(clean.slice(6, 8), 16) : 255,
		};
	}
	throw new Error(`Invalid hex color: "${hex}"`);
}

export function rgbToHex(r, g, b, a = 255) {
	const to2 = (v) => clampByte(v).toString(16).padStart(2, '0');
	return a < 255 ? `#${to2(r)}${to2(g)}${to2(b)}${to2(a)}` : `#${to2(r)}${to2(g)}${to2(b)}`;
}

export function clampByte(v) {
	return Math.max(0, Math.min(255, Math.round(v)));
}

function clamp01(v) {
	return Math.max(0, Math.min(1, v));
}

function srgbToLinear(c) {
	const v = c / 255;
	return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(v) {
	const c = clamp01(v);
	return clampByte((c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255);
}

// Perceptual OKLab / OKLCH conversion for clean hue-shifted pixel art ramps
export function rgbToOklch(r, g, b) {
	const lr = srgbToLinear(r);
	const lg = srgbToLinear(g);
	const lb = srgbToLinear(b);

	const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
	const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
	const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

	const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
	const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
	const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

	const C = Math.sqrt(A * A + B * B);
	let H = (Math.atan2(B, A) * 180) / Math.PI;
	if (H < 0) H += 360;
	return { L, C, H };
}

export function oklchToRgb(L, C, H) {
	const rad = (H * Math.PI) / 180;
	const A = C * Math.cos(rad);
	const B = C * Math.sin(rad);

	const l_ = L + 0.3963377774 * A + 0.2158037573 * B;
	const m_ = L - 0.1055613458 * A - 0.0638541728 * B;
	const s_ = L - 0.0894841775 * A - 1.291485548 * B;

	const l = l_ * l_ * l_;
	const m = m_ * m_ * m_;
	const s = s_ * s_ * s_;

	const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
	const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
	const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

	// Soft chroma gamut clamp if any channel goes out of sRGB range
	if (lr < -0.001 || lr > 1.001 || lg < -0.001 || lg > 1.001 || lb < -0.001 || lb > 1.001) {
		if (C > 0.002) {
			return oklchToRgb(L, C * 0.9, H);
		}
	}
	return { r: linearToSrgb(lr), g: linearToSrgb(lg), b: linearToSrgb(lb) };
}

function shortestHueDelta(fromDeg, toDeg) {
	let d = ((toDeg - fromDeg + 540) % 360) - 180;
	if (d < -180) d += 360;
	return d;
}

function getSectorTargets(hueDeg) {
	const h = ((hueDeg % 360) + 360) % 360;
	// Warm yellows, tans, ochres, ivories -> shadows shift to warm umber/chestnut (NEVER green!)
	if (h >= 45 && h < 115) {
		return { shadowTarget: 32, highlightTarget: 62, maxShadowShift: 14, maxHighlightShift: 10 };
	}
	// Reds, terracottas, oranges -> shadows shift to deep burgundy/plum-umber
	if (h < 45 || h >= 330) {
		return { shadowTarget: 356, highlightTarget: 58, maxShadowShift: 14, maxHighlightShift: 12 };
	}
	// Greens, olives, moss -> shadows shift gently to cool pine/slate-teal
	if (h >= 115 && h < 180) {
		return { shadowTarget: 192, highlightTarget: 95, maxShadowShift: 16, maxHighlightShift: 12 };
	}
	// Blues, teals, purples -> shadows shift to deep indigo
	return { shadowTarget: 262, highlightTarget: 205, maxShadowShift: 18, maxHighlightShift: 12 };
}

/**
 * Generates a perceptual OKLCH hue-shifted pixel-art color ramp (darkest -> brightest).
 * Uses hue-sector-aware shadow targets so warm tans/ivories shift to umber (never green),
 * clamps chroma smoothly in deep shadows to avoid neon clipping, and supports ambient harmonization.
 */
export function generateHueShiftedRamp(baseHex, options = {}) {
	const steps = Math.max(3, Math.min(11, Number(options.steps) || 6));
	const base = hexToRgb(baseHex);
	const ok = rgbToOklch(base.r, base.g, base.b);
	const sector = getSectorTargets(ok.H);

	const shadowShift = options.shadow_hue_shift ?? sector.maxShadowShift;
	const highlightShift = options.highlight_hue_shift ?? sector.maxHighlightShift;
	const shadowHueTarget = options.shadow_hue_target ?? sector.shadowTarget;
	const highlightHueTarget = options.highlight_hue_target ?? sector.highlightTarget;
	const contrast = options.contrast ?? 0.30;
	const satArc = options.saturation_arc ?? 0.015;
	const shadowDrop = options.shadow_drop ?? contrast * 1.05;
	const highlightLift = options.highlight_lift ?? contrast * 0.90;

	const harmonizeTint = options.harmonize_tint ? hexToRgb(options.harmonize_tint) : null;
	const harmonizeAmount = Math.max(0, Math.min(0.6, Number(options.harmonize_amount) || 0));

	const mid = (steps - 1) / 2;
	const colors = [];

	for (let i = 0; i < steps; i++) {
		const t = (i - mid) / Math.max(1, mid); // -1 (darkest) -> 0 (base) -> +1 (brightest)
		let rgb;
		if (Math.abs(t) < 1e-6) {
			rgb = { r: base.r, g: base.g, b: base.b };
		} else if (t < 0) {
			const u = -t;
			const L = Math.max(0.11, ok.L - Math.pow(u, 0.94) * Math.min(shadowDrop, Math.max(0.10, ok.L - 0.11)));
			// Desaturate gently as values deepen so shadows look earthy/grounded, never neon
			const darkCap = L < 0.30 ? 0.55 + 0.45 * (L / 0.30) : 1.0;
			const rawC = ok.C * (1 - 0.18 * u * u) + satArc * Math.sin(u * Math.PI * 0.65);
			const C = Math.max(0, Math.min(rawC * darkCap, L * 0.42));
			const dir = Math.sign(shortestHueDelta(ok.H, shadowHueTarget)) || -1;
			const maxMove = Math.abs(shortestHueDelta(ok.H, shadowHueTarget));
			const H = (ok.H + dir * Math.min(maxMove, shadowShift * u) + 360) % 360;
			rgb = oklchToRgb(L, C, H);
		} else {
			const u = t;
			const L = Math.min(0.95, ok.L + Math.pow(u, 0.94) * Math.min(highlightLift, Math.max(0.10, 0.95 - ok.L)));
			// Highlights soften chroma slightly for natural sunlit warmth
			const C = Math.max(0, ok.C * (1 - 0.36 * u) + satArc * 0.15 * (1 - u));
			const dir = Math.sign(shortestHueDelta(ok.H, highlightHueTarget)) || 1;
			const maxMove = Math.abs(shortestHueDelta(ok.H, highlightHueTarget));
			const H = (ok.H + dir * Math.min(maxMove, highlightShift * u) + 360) % 360;
			rgb = oklchToRgb(L, C, H);
		}

		if (harmonizeTint && harmonizeAmount > 0) {
			rgb = {
				r: clampByte(rgb.r * (1 - harmonizeAmount) + harmonizeTint.r * harmonizeAmount),
				g: clampByte(rgb.g * (1 - harmonizeAmount) + harmonizeTint.g * harmonizeAmount),
				b: clampByte(rgb.b * (1 - harmonizeAmount) + harmonizeTint.b * harmonizeAmount),
			};
		}
		colors.push(rgbToHex(rgb.r, rgb.g, rgb.b));
	}
	return colors;
}

export function generateBridgeRamp(anchors, options = {}) {
	if (!Array.isArray(anchors) || anchors.length < 2) {
		throw new Error('generateBridgeRamp requires at least 2 anchor hex colors');
	}
	const steps = Math.max(3, Math.min(24, Number(options.steps) || 12));
	const harmonizeTint = options.harmonize_tint ? hexToRgb(options.harmonize_tint) : null;
	const harmonizeAmount = Math.max(0, Math.min(0.6, Number(options.harmonize_amount) || 0));

	const okAnchors = anchors.map((hex) => {
		const rgb = hexToRgb(hex);
		return rgbToOklch(rgb.r, rgb.g, rgb.b);
	});
	const segCount = okAnchors.length - 1;
	const colors = [];

	for (let i = 0; i < steps; i++) {
		const u = steps === 1 ? 0 : i / (steps - 1);
		const scaled = u * segCount;
		const seg = Math.min(segCount - 1, Math.floor(scaled));
		const t = scaled - seg;
		const a = okAnchors[seg];
		const b = okAnchors[seg + 1];

		const L = a.L + (b.L - a.L) * t;
		const C = a.C + (b.C - a.C) * t;
		let H;
		// Avoid wild hue swings across near-achromatic anchors
		if (a.C < 0.006 && b.C >= 0.006) H = b.H;
		else if (b.C < 0.006 && a.C >= 0.006) H = a.H;
		else {
			const dH = shortestHueDelta(a.H, b.H);
			H = (a.H + dH * t + 360) % 360;
		}
		let rgb = oklchToRgb(Math.max(0.05, Math.min(0.98, L)), Math.max(0, C), H);
		if (harmonizeTint && harmonizeAmount > 0) {
			rgb = {
				r: clampByte(rgb.r * (1 - harmonizeAmount) + harmonizeTint.r * harmonizeAmount),
				g: clampByte(rgb.g * (1 - harmonizeAmount) + harmonizeTint.g * harmonizeAmount),
				b: clampByte(rgb.b * (1 - harmonizeAmount) + harmonizeTint.b * harmonizeAmount),
			};
		}
		colors.push(rgbToHex(rgb.r, rgb.g, rgb.b));
	}
	return colors;
}

export function buildPaletteFromRamps(ramps, extraColors = []) {
	const entries = [{ hex: '#000000', a: 0, label: 'transparent' }];
	const rampMeta = {};
	for (const [name, colors] of Object.entries(ramps)) {
		const startIndex = entries.length;
		const indices = [];
		for (let i = 0; i < colors.length; i++) {
			const rgb = hexToRgb(colors[i]);
			const idx = entries.length;
			entries.push({ hex: rgbToHex(rgb.r, rgb.g, rgb.b), a: 255, label: `${name}_${i}` });
			indices.push(idx);
		}
		rampMeta[name] = { start: startIndex, indices, colors: colors.map((c) => c.toLowerCase()) };
	}
	for (const c of extraColors) {
		const rgb = hexToRgb(c.hex || c);
		entries.push({ hex: rgbToHex(rgb.r, rgb.g, rgb.b), a: rgb.a ?? 255, label: c.label || undefined });
	}
	return { entries, ramps: rampMeta };
}

export const STYLE_PROFILES = {
	naturalist_voxel: {
		id: 'naturalist_voxel',
		description: 'F&A Revival / Alex\'s Mobs / Cobblemon gold standard: rich continuous OKLCH glazing, tactile cylindrical hide rest zones, drip countershading, subtle chromatic crevice AO, zero dithering or box outlines.',
		ramp_steps: 9,
		shadow_hue_shift: 12,
		highlight_hue_shift: 10,
		contrast: 0.30,
		dither: 'none',
		dither_strength: 0,
		light_strength: 0.06,
		ao_strength: 0.24,
		bevel_highlight: 0,
		center_dome: 0,
		outline: null,
		noise_amount: 0.28,
		surface_pattern: 'tactile_hide',
		shading_mode: 'painterly_glaze',
	},
	minecraft_jappa: {
		id: 'minecraft_jappa',
		description: 'Modern Minecraft (Jappa) look: cohesive 6-step ramps, clean pixel clusters, subtle crevice AO + gentle top edge clarity, zero checkerboard dithering or harsh outlines.',
		ramp_steps: 6,
		shadow_hue_shift: 14,
		highlight_hue_shift: 11,
		contrast: 0.30,
		dither: 'none',
		dither_strength: 0,
		light_strength: 0.12,
		ao_strength: 0.26,
		bevel_highlight: 0.14,
		center_dome: 0,
		outline: null,
		noise_amount: 0.08,
		surface_pattern: 'subtle_weave',
		shading_mode: 'ramp_step',
	},
	vanilla_classic: {
		id: 'vanilla_classic',
		description: 'Classic crisp Minecraft pixel art: tighter 4-step ramps, clean face separation, mild pixel grain, no dithering.',
		ramp_steps: 4,
		shadow_hue_shift: 10,
		highlight_hue_shift: 8,
		contrast: 0.30,
		dither: 'none',
		dither_strength: 0,
		light_strength: 0.12,
		ao_strength: 0.24,
		bevel_highlight: 0.12,
		center_dome: 0,
		outline: null,
		noise_amount: 0.12,
		surface_pattern: 'subtle_weave',
		shading_mode: 'ramp_step',
	},
	painterly_pixel: {
		id: 'painterly_pixel',
		description: 'Painterly organic pixel art: continuous OKLCH multi-tone glazing, tactile micro-surface grain, soft volumetric shading and chromatic crevice AO, zero posterization or harsh noise.',
		ramp_steps: 9,
		shadow_hue_shift: 18,
		highlight_hue_shift: 14,
		contrast: 0.34,
		dither: 'none',
		dither_strength: 0,
		light_strength: 0.10,
		ao_strength: 0.28,
		bevel_highlight: 0,
		center_dome: 0,
		outline: null,
		noise_amount: 0.30,
		surface_pattern: 'tactile_hide',
		shading_mode: 'painterly_glaze',
	},
	cel_outline: {
		id: 'cel_outline',
		description: 'Comic / cel-shaded pixel art: punchy 4-step high-contrast ramps, selective outline strictly on interior color transitions (never boxing every UV face).',
		ramp_steps: 4,
		shadow_hue_shift: 16,
		highlight_hue_shift: 12,
		contrast: 0.38,
		dither: 'none',
		dither_strength: 0,
		light_strength: 0.16,
		ao_strength: 0.28,
		bevel_highlight: 0.16,
		center_dome: 0,
		outline: { mode: 'selective', place: 'color_edges', darkness: 0.42, edge_threshold: 48 },
		noise_amount: 0.04,
		surface_pattern: 'subtle_weave',
		shading_mode: 'ramp_step',
	},
	retro_16bit: {
		id: 'retro_16bit',
		description: 'SNES/GBA 16-bit sprite style: cohesive 5-step ramps, gentle Bayer 4x4 transition accents, selective interior color-edge outlines (no per-cube border cages).',
		ramp_steps: 5,
		shadow_hue_shift: 18,
		highlight_hue_shift: 14,
		contrast: 0.38,
		dither: 'bayer4x4',
		dither_strength: 0.25,
		light_strength: 0.16,
		ao_strength: 0.28,
		bevel_highlight: 0.12,
		center_dome: 0,
		outline: { mode: 'selective', place: 'color_edges', darkness: 0.42, edge_threshold: 45 },
		noise_amount: 0.06,
		surface_pattern: 'subtle_weave',
		shading_mode: 'ramp_step',
	},
	stylized_hd: {
		id: 'stylized_hd',
		description: 'High-density stylized pixel art: wide 8-step ramps, fine tactile surface weave, clean crevice AO and soft form modeling.',
		ramp_steps: 8,
		shadow_hue_shift: 15,
		highlight_hue_shift: 12,
		contrast: 0.34,
		dither: 'none',
		dither_strength: 0,
		light_strength: 0.14,
		ao_strength: 0.32,
		bevel_highlight: 0.08,
		center_dome: 0,
		outline: null,
		noise_amount: 0.16,
		surface_pattern: 'tactile_hide',
		shading_mode: 'painterly_glaze',
	},
};

export function findNearestColorIndex(rgb, rampColorsRgb) {
	let best = 0;
	let bestDist = Infinity;
	for (let i = 0; i < rampColorsRgb.length; i++) {
		const c = rampColorsRgb[i];
		// Weighted perceptual distance (approx redmean)
		const rmean = (rgb.r + c.r) / 2;
		const dr = rgb.r - c.r;
		const dg = rgb.g - c.g;
		const db = rgb.b - c.b;
		const d = (2 + rmean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rmean) / 256) * db * db;
		if (d < bestDist) {
			bestDist = d;
			best = i;
		}
	}
	return { index: best, dist: Math.sqrt(bestDist) };
}
