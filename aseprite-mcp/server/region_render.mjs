import { PNG } from 'pngjs';
import { hexToRgb } from './palette_engine.mjs';

// Compact 3x5 uppercase pixel font for crisp annotations on zoomed pixel-art sheets
const FONT_3X5 = {
	'0': [0b111, 0b101, 0b101, 0b101, 0b111],
	'1': [0b010, 0b110, 0b010, 0b010, 0b111],
	'2': [0b111, 0b001, 0b111, 0b100, 0b111],
	'3': [0b111, 0b001, 0b111, 0b001, 0b111],
	'4': [0b101, 0b101, 0b111, 0b001, 0b001],
	'5': [0b111, 0b100, 0b111, 0b001, 0b111],
	'6': [0b111, 0b100, 0b111, 0b101, 0b111],
	'7': [0b111, 0b001, 0b010, 0b010, 0b010],
	'8': [0b111, 0b101, 0b111, 0b101, 0b111],
	'9': [0b111, 0b101, 0b111, 0b001, 0b111],
	A: [0b010, 0b101, 0b111, 0b101, 0b101],
	B: [0b110, 0b101, 0b110, 0b101, 0b110],
	C: [0b111, 0b100, 0b100, 0b100, 0b111],
	D: [0b110, 0b101, 0b101, 0b101, 0b110],
	E: [0b111, 0b100, 0b110, 0b100, 0b111],
	F: [0b111, 0b100, 0b110, 0b100, 0b100],
	G: [0b111, 0b100, 0b101, 0b101, 0b111],
	H: [0b101, 0b101, 0b111, 0b101, 0b101],
	I: [0b111, 0b010, 0b010, 0b010, 0b111],
	J: [0b001, 0b001, 0b001, 0b101, 0b111],
	K: [0b101, 0b101, 0b110, 0b101, 0b101],
	L: [0b100, 0b100, 0b100, 0b100, 0b111],
	M: [0b101, 0b111, 0b111, 0b101, 0b101],
	N: [0b111, 0b101, 0b101, 0b101, 0b101],
	O: [0b111, 0b101, 0b101, 0b101, 0b111],
	P: [0b111, 0b101, 0b111, 0b100, 0b100],
	Q: [0b111, 0b101, 0b101, 0b111, 0b001],
	R: [0b110, 0b101, 0b110, 0b101, 0b101],
	S: [0b111, 0b100, 0b111, 0b001, 0b111],
	T: [0b111, 0b010, 0b010, 0b010, 0b010],
	U: [0b101, 0b101, 0b101, 0b101, 0b111],
	V: [0b101, 0b101, 0b101, 0b101, 0b010],
	W: [0b101, 0b101, 0b111, 0b111, 0b101],
	X: [0b101, 0b101, 0b010, 0b101, 0b101],
	Y: [0b101, 0b101, 0b010, 0b010, 0b010],
	Z: [0b111, 0b001, 0b010, 0b100, 0b111],
	':': [0b000, 0b010, 0b000, 0b010, 0b000],
	'.': [0b000, 0b000, 0b000, 0b000, 0b010],
	'-': [0b000, 0b000, 0b111, 0b000, 0b000],
	'_': [0b000, 0b000, 0b000, 0b000, 0b111],
	'+': [0b000, 0b010, 0b111, 0b010, 0b000],
	'/': [0b001, 0b001, 0b010, 0b100, 0b100],
	'(': [0b010, 0b100, 0b100, 0b100, 0b010],
	')': [0b010, 0b001, 0b001, 0b001, 0b010],
	'#': [0b101, 0b111, 0b101, 0b111, 0b101],
	'|': [0b010, 0b010, 0b010, 0b010, 0b010],
	'^': [0b010, 0b101, 0b000, 0b000, 0b000],
	'<': [0b001, 0b010, 0b100, 0b010, 0b001],
	'>': [0b100, 0b010, 0b001, 0b010, 0b100],
	'=': [0b000, 0b111, 0b000, 0b111, 0b000],
	'[': [0b110, 0b100, 0b100, 0b100, 0b110],
	']': [0b011, 0b001, 0b001, 0b001, 0b011],
	' ': [0b000, 0b000, 0b000, 0b000, 0b000],
};

export function makePng(width, height, bg = [24, 26, 34, 255]) {
	const png = new PNG({ width, height });
	for (let i = 0; i < width * height; i++) {
		const o = i * 4;
		png.data[o] = bg[0];
		png.data[o + 1] = bg[1];
		png.data[o + 2] = bg[2];
		png.data[o + 3] = bg[3];
	}
	return png;
}

export function setPx(png, x, y, r, g, b, a = 255) {
	if (x < 0 || y < 0 || x >= png.width || y >= png.height) return;
	const o = (y * png.width + x) * 4;
	if (a >= 255) {
		png.data[o] = r;
		png.data[o + 1] = g;
		png.data[o + 2] = b;
		png.data[o + 3] = 255;
	} else if (a > 0) {
		const sa = a / 255;
		const da = png.data[o + 3] / 255;
		const outA = sa + da * (1 - sa);
		if (outA <= 0) return;
		png.data[o] = Math.round((r * sa + png.data[o] * da * (1 - sa)) / outA);
		png.data[o + 1] = Math.round((g * sa + png.data[o + 1] * da * (1 - sa)) / outA);
		png.data[o + 2] = Math.round((b * sa + png.data[o + 2] * da * (1 - sa)) / outA);
		png.data[o + 3] = Math.round(outA * 255);
	}
}

export function fillRect(png, x, y, w, h, r, g, b, a = 255) {
	const x0 = Math.max(0, Math.floor(x));
	const y0 = Math.max(0, Math.floor(y));
	const x1 = Math.min(png.width, Math.floor(x + w));
	const y1 = Math.min(png.height, Math.floor(y + h));
	for (let py = y0; py < y1; py++) {
		for (let px = x0; px < x1; px++) {
			setPx(png, px, py, r, g, b, a);
		}
	}
}

export function strokeRect(png, x, y, w, h, r, g, b, a = 255, thick = 1) {
	fillRect(png, x, y, w, thick, r, g, b, a);
	fillRect(png, x, y + h - thick, w, thick, r, g, b, a);
	fillRect(png, x, y, thick, h, r, g, b, a);
	fillRect(png, x + w - thick, y, thick, h, r, g, b, a);
}

export function drawText(png, text, x, y, color = [235, 240, 248, 255], scale = 2) {
	const up = String(text).toUpperCase();
	let cx = Math.floor(x);
	const cy = Math.floor(y);
	for (const ch of up) {
		const glyph = FONT_3X5[ch] || FONT_3X5[' '];
		for (let row = 0; row < 5; row++) {
			for (let col = 0; col < 3; col++) {
				if ((glyph[row] >> (2 - col)) & 1) {
					fillRect(png, cx + col * scale, cy + row * scale, scale, scale, color[0], color[1], color[2], color[3] ?? 255);
				}
			}
		}
		cx += 4 * scale;
	}
}

export function faceColor(faceDir) {
	switch (faceDir) {
		case 'north': return [255, 95, 86];
		case 'south': return [245, 158, 11];
		case 'east': return [39, 201, 63];
		case 'west': return [168, 85, 247];
		case 'up': return [56, 189, 248];
		case 'down': return [236, 72, 153];
		default: return [180, 190, 205];
	}
}

export function renderCanvasPreview(srcPngBuffer, options = {}) {
	const src = PNG.sync.read(srcPngBuffer);
	const maxDim = Math.max(src.width, src.height, 1);
	const minOutput = options.size || 768;
	const scale = Math.max(1, Math.min(24, Math.ceil(minOutput / maxDim)));
	const footerH = 34;
	const cw = src.width * scale;
	const ch = src.height * scale;
	const out = makePng(cw, ch + footerH, [18, 21, 28, 255]);

	const checkerSize = Math.max(4, Math.floor(scale / 2) || 4);
	for (let y = 0; y < src.height; y++) {
		for (let x = 0; x < src.width; x++) {
			const sx = x * scale;
			const sy = y * scale;
			// Checkerboard underneath
			for (let dy = 0; dy < scale; dy++) {
				for (let dx = 0; dx < scale; dx++) {
					const ck = (Math.floor((sx + dx) / checkerSize) + Math.floor((sy + dy) / checkerSize)) & 1;
					const bg = ck ? 52 : 38;
					setPx(out, sx + dx, sy + dy, bg, bg + 3, bg + 8, 255);
				}
			}
			const so = (y * src.width + x) * 4;
			const r = src.data[so];
			const g = src.data[so + 1];
			const b = src.data[so + 2];
			const a = src.data[so + 3];
			if (a > 0) fillRect(out, sx, sy, scale, scale, r, g, b, a);
		}
	}

	if (options.show_grid && scale >= 4) {
		for (let x = 0; x <= src.width; x++) {
			fillRect(out, x * scale, 0, 1, ch, 255, 255, 255, 28);
		}
		for (let y = 0; y <= src.height; y++) {
			fillRect(out, 0, y * scale, cw, 1, 255, 255, 255, 28);
		}
	}

	if (options.faces && options.show_uv !== false) {
		for (const f of options.faces) {
			const col = faceColor(f.face);
			const rx = f.rect.x * scale;
			const ry = f.rect.y * scale;
			const rw = f.rect.w * scale;
			const rh = f.rect.h * scale;
			strokeRect(out, rx, ry, rw, rh, col[0], col[1], col[2], 200, Math.max(1, Math.min(2, Math.floor(scale / 5))));
		}
	}

	if (options.locked_rects && options.locked_rects.length > 0) {
		const mask = new Uint8Array(src.width * src.height);
		for (const r of options.locked_rects) {
			for (let y = Math.max(0, r.y); y < Math.min(src.height, r.y + r.h); y++) {
				for (let x = Math.max(0, r.x); x < Math.min(src.width, r.x + r.w); x++) {
					mask[y * src.width + x] = 1;
				}
			}
		}
		for (let y = 0; y < src.height; y++) {
			for (let x = 0; x < src.width; x++) {
				if (!mask[y * src.width + x]) {
					fillRect(out, x * scale, y * scale, scale, scale, 10, 12, 18, 150);
				}
			}
		}
		for (const r of options.locked_rects) {
			strokeRect(out, r.x * scale, r.y * scale, r.w * scale, r.h * scale, 255, 230, 80, 240, Math.max(1, Math.min(2, Math.floor(scale / 4))));
		}
	}

	fillRect(out, 0, ch, cw, footerH, 14, 17, 24, 255);
	const label = options.label || `${src.width}X${src.height}PX  SCALE:${scale}X`;
	drawText(out, label, 10, ch + 12, [225, 232, 245, 255], 2);

	return PNG.sync.write(out);
}

/**
 * Renders zoomed contact sheet of one or more UV faces with local coordinate ticks,
 * world-direction compass arrows, and exact pixel grid.
 */
export function renderRegionInspect(srcPngBuffer, faces, options = {}) {
	const src = PNG.sync.read(srcPngBuffer);
	const items = faces.filter((f) => f.rect.w > 0 && f.rect.h > 0).slice(0, 12);
	if (items.length === 0) throw new Error('No non-empty faces matched the region selector.');

	const cols = Math.min(items.length, items.length <= 2 ? items.length : items.length <= 6 ? 3 : 4);
	const rows = Math.ceil(items.length / cols);
	const cellW = options.cell_width || 300;
	const cellH = options.cell_height || 260;
	const margin = 10;
	const headerH = 26;
	const footerH = 26;
	const rulerPad = 24;

	const outW = cols * cellW + (cols + 1) * margin;
	const outH = rows * cellH + (rows + 1) * margin + 28;
	const out = makePng(outW, outH, [16, 19, 25, 255]);

	const title = options.title || `REGION INSPECT (${items.length} FACES)`;
	drawText(out, title, margin, 9, [235, 242, 255, 255], 2);

	items.forEach((f, idx) => {
		const colIdx = idx % cols;
		const rowIdx = Math.floor(idx / cols);
		const cx = margin + colIdx * (cellW + margin);
		const cy = 28 + margin + rowIdx * (cellH + margin);

		fillRect(out, cx, cy, cellW, cellH, 24, 28, 37, 255);
		const fc = faceColor(f.face);
		strokeRect(out, cx, cy, cellW, cellH, fc[0], fc[1], fc[2], 220, 2);

		// Header
		fillRect(out, cx + 2, cy + 2, cellW - 4, headerH - 2, 18, 22, 30, 255);
		const shortName = `${f.cube}:${f.face}`.slice(0, 26);
		drawText(out, shortName, cx + 8, cy + 9, [240, 244, 252, 255], 2);

		const availW = cellW - rulerPad - 18;
		const availH = cellH - headerH - footerH - rulerPad - 12;
		const scale = Math.max(2, Math.min(32, Math.floor(Math.min(availW / f.rect.w, availH / f.rect.h))));
		const drawW = f.rect.w * scale;
		const drawH = f.rect.h * scale;
		const ox = cx + rulerPad + Math.floor((availW - drawW) / 2);
		const oy = cy + headerH + rulerPad + Math.floor((availH - drawH) / 2);

		// Draw face pixels
		for (let ly = 0; ly < f.rect.h; ly++) {
			for (let lx = 0; lx < f.rect.w; lx++) {
				const sx = f.rect.x + lx;
				const sy = f.rect.y + ly;
				const px = ox + lx * scale;
				const py = oy + ly * scale;
				const ck = (lx + ly) & 1;
				fillRect(out, px, py, scale, scale, ck ? 52 : 40, ck ? 56 : 44, ck ? 66 : 52, 255);
				if (sx >= 0 && sy >= 0 && sx < src.width && sy < src.height) {
					const so = (sy * src.width + sx) * 4;
					if (src.data[so + 3] > 0) {
						fillRect(out, px, py, scale, scale, src.data[so], src.data[so + 1], src.data[so + 2], src.data[so + 3]);
					}
				}
			}
		}

		// Pixel grid
		if (scale >= 5) {
			for (let lx = 0; lx <= f.rect.w; lx++) fillRect(out, ox + lx * scale, oy, 1, drawH, 255, 255, 255, 42);
			for (let ly = 0; ly <= f.rect.h; ly++) fillRect(out, ox, oy + ly * scale, drawW, 1, 255, 255, 255, 42);
		}
		strokeRect(out, ox, oy, drawW, drawH, fc[0], fc[1], fc[2], 255, 1);

		// Local X / Y ticks
		const xStep = f.rect.w > 16 ? 4 : f.rect.w > 8 ? 2 : 1;
		const yStep = f.rect.h > 16 ? 4 : f.rect.h > 8 ? 2 : 1;
		for (let lx = 0; lx < f.rect.w; lx += xStep) {
			drawText(out, String(lx), ox + lx * scale + 1, oy - 10, [160, 175, 200, 255], 1);
		}
		for (let ly = 0; ly < f.rect.h; ly += yStep) {
			drawText(out, String(ly), ox - 14, oy + ly * scale + Math.max(0, Math.floor((scale - 5) / 2)), [160, 175, 200, 255], 1);
		}

		// Footer with UV coords and orientation compass
		const fy = cy + cellH - footerH;
		fillRect(out, cx + 2, fy, cellW - 4, footerH - 2, 18, 22, 30, 255);
		const mirrorTag = f.mirrored ? ' MIR' : '';
		const meta = `${f.rect.x},${f.rect.y} ${f.rect.w}X${f.rect.h}${mirrorTag} UP:${f.up_axis || '?'}`;
		drawText(out, meta, cx + 8, fy + 8, [195, 212, 238, 255], 1);
		const normMeta = `N:${f.world_normal_label || '?'}`;
		drawText(out, normMeta, cx + cellW - 60, fy + 8, [fc[0], fc[1], fc[2], 255], 1);
	});

	return PNG.sync.write(out);
}

export function renderPalettePreview(paletteEntries, ramps = {}, title = 'PALETTE') {
	const cols = 16;
	const swatch = 36;
	const pad = 4;
	const rows = Math.max(1, Math.ceil(paletteEntries.length / cols));
	const rampEntries = Object.entries(ramps);
	const rampSectionH = rampEntries.length > 0 ? rampEntries.length * 42 + 30 : 0;

	const w = Math.max(cols * (swatch + pad) + pad + 20, 660);
	const h = 34 + rows * (swatch + pad + 12) + rampSectionH + 16;
	const out = makePng(w, h, [18, 21, 28, 255]);

	drawText(out, `${title} (${paletteEntries.length} COLORS)`, 12, 10, [240, 245, 255, 255], 2);

	paletteEntries.forEach((entry, idx) => {
		const c = idx % cols;
		const r = Math.floor(idx / cols);
		const x = 12 + c * (swatch + pad);
		const y = 34 + r * (swatch + pad + 12);
		const rgb = hexToRgb(entry.hex || '#000000');
		const a = entry.a === undefined ? (idx === 0 ? 0 : 255) : entry.a;
		if (a === 0) {
			fillRect(out, x, y, swatch, swatch, 52, 56, 66, 255);
			fillRect(out, x, y, swatch / 2, swatch / 2, 36, 40, 48, 255);
			fillRect(out, x + swatch / 2, y + swatch / 2, swatch / 2, swatch / 2, 36, 40, 48, 255);
		} else {
			fillRect(out, x, y, swatch, swatch, rgb.r, rgb.g, rgb.b, 255);
		}
		strokeRect(out, x, y, swatch, swatch, 100, 110, 130, 180, 1);
		drawText(out, String(idx), x + 2, y + swatch + 2, [205, 214, 232, 255], 1);
	});

	if (rampEntries.length > 0) {
		let ry = 34 + rows * (swatch + pad + 12) + 14;
		drawText(out, 'NAMED HUE-SHIFTED RAMPS', 12, ry, [235, 210, 120, 255], 2);
		ry += 20;
		for (const [name, info] of rampEntries) {
			drawText(out, name.slice(0, 12), 12, ry + 10, [225, 232, 245, 255], 2);
			const colors = info.colors || [];
			colors.forEach((hex, si) => {
				const rgb = hexToRgb(hex);
				const sx = 140 + si * 48;
				fillRect(out, sx, ry, 44, 26, rgb.r, rgb.g, rgb.b, 255);
				strokeRect(out, sx, ry, 44, 26, 220, 228, 240, 120, 1);
				drawText(out, String(info.indices?.[si] ?? si), sx + 2, ry + 29, [180, 192, 215, 255], 1);
			});
			ry += 42;
		}
	}

	return PNG.sync.write(out);
}
