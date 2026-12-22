// Module 2: Smilodon torso, neck, bobtail & alpha-cutout dorsal mane cards (ALL unique faces!)
export const TORSO_BELLY_TAIL_FACES = [
	// ── chest (11x11x12 -> north/south 11x11, east/west 12x11, up/down 11x12) ──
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
			'bBbCbbBQBbCb',
		],
	},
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
			'2cCbbBQBbC2',
			'cCbBQQQBbCc',
			'cbBQQQQQbbc',
			'cbbBBBBBBbc',
		],
	},
	{
		face: 'chest:south',
		mirror_pair: false,
		rows: [
			'1122dd22211',
			'1222dd22221',
			'22dd222dd22',
			'22222222222',
			'222mm2mm222',
			'22222222222',
			'22c22222c22',
			'2cCCbbbCCc2',
			'cCbBBBBBbc2',
			'cbBQQQQBbbc',
			'cbbBBBBbbcc',
		],
	},
	{
		face: 'chest:up',
		mirror_pair: false,
		rows: [
			'22222122ee2',
			'2ee22122ee2',
			'2ee22122222',
			'2222212ee22',
			'222ee122222',
			'222ee122ee2',
			'2ee22122e3e',
			'222221222ee',
			'22222122222',
			'22ee212ee22',
			'22ee2122222',
			'22222122222',
		],
	},
	// 3-tone cylindrically shaded warm sunlit cream belly!
	{
		face: 'chest:down',
		mirror_pair: false,
		rows: [
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'cCbBBBBBbCc',
			'cCCbbbbbCCc',
		],
	},

	// ── basin (9x10x11 -> north/south 9x10, east/west 11x10, up/down 9x11) ──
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
			'bBbCbbBQBbb',
		],
	},
	{
		face: 'basin:north',
		mirror_pair: false,
		rows: [
			'1122d2211',
			'1222dd221',
			'22dd22222',
			'22222dd22',
			'22mm22222',
			'22222mm22',
			'2cC222Cc2',
			'cCbbbbbCc',
			'CbBBBBBbC',
			'bBQQQQQBb',
		],
	},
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
			'2CbBQBBb2',
			'cCbBQQBbc',
			'cCbbBBbCc',
			'ccbbbbbcc',
		],
	},
	{
		face: 'basin:up',
		mirror_pair: false,
		rows: [
			'222212ee2',
			'2ee212ee2',
			'222212222',
			'22ee12222',
			'2222122ee',
			'2ee212222',
			'222212ee2',
			'22ee12e3e',
			'222212222',
			'2ee212222',
			'2222122ee',
		],
	},
	{
		face: 'basin:down',
		mirror_pair: false,
		rows: [
			'CbBQQQBbC',
			'CbBQQQBbC',
			'CbBQQQBbC',
			'CbBQQQBbC',
			'CbBQQQBbC',
			'CbBQQQBbC',
			'CbBQQQBbC',
			'CbBQQQBbC',
			'CbBQQQBbC',
			'cCbBBBbCc',
			'cCCbbbCCc',
		],
	},

	// ── neck (6x8x9 -> north/south 6x8, east/west 9x8, up/down 6x9) ──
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
			'bBbCbbQbb',
		],
	},
	{
		face: 'neck:north',
		mirror_pair: false,
		rows: [
			'12dd21',
			'222222',
			'2dd222',
			'2222mm',
			'cC22Cc',
			'CbBBbC',
			'bBQQBb',
			'CbBBbC',
		],
	},
	{
		face: 'neck:south',
		mirror_pair: false,
		rows: [
			'122221',
			'21dd12',
			'222222',
			'2mm2m2',
			'222222',
			'cCbbCc',
			'CbBBbC',
			'cCbBbC',
		],
	},
	{
		face: 'neck:up',
		mirror_pair: false,
		rows: [
			'221122',
			'2ee122',
			'2211ee',
			'221122',
			'2ee122',
			'221122',
			'221ee2',
			'221122',
			'221122',
		],
	},
	{
		face: 'neck:down',
		mirror_pair: false,
		rows: [
			'CbQQbC',
			'CbQQbC',
			'CbQQbC',
			'CbQQbC',
			'CbQQbC',
			'CbQQbC',
			'cBBBBc',
			'cCbbCc',
			'4cCCc4',
		],
	},

	// ── tail (2x5x2 -> all sides 2x5, up/down 2x2) ──
	{ face: 'tail:east',  mirror_pair: true,  rows: ['23', 'mm', '22', 'dd', 'DD'] },
	{ face: 'tail:north', mirror_pair: false, rows: ['23', 'mm', '22', 'dd', 'DD'] },
	{ face: 'tail:south', mirror_pair: false, rows: ['12', 'dm', '12', 'dD', 'DD'] },
	{ face: 'tail:up',    mirror_pair: false, rows: ['23', '12'] },
	{ face: 'tail:down',  mirror_pair: false, rows: ['dD', 'DD'] },
];

// Jagged alpha-cutout dorsal fur tufts (only visible alpha-card sides; transparent pixels stay 0!)
export function buildManeFaces(legend) {
	const specs = [
		['maneR:east', 8, 2], ['maneL:west', 8, 2],
		['lowermaneR:east', 8, 4], ['lowermaneL:west', 8, 4],
		['backmaneR:east', 12, 2], ['backmaneL:west', 12, 2],
	];
	const out = [];
	for (const [face, w, h] of specs) {
		const rows = [];
		for (let y = 0; y < h; y++) {
			let row = '';
			for (let x = 0; x < w; x++) {
				if (y === 0) row += (x % 3 === 1) ? 'D' : (x % 2 === 0 ? '0' : '.');
				else if (y === h - 1) row += (x % 2 === 0 ? '2' : '3');
				else row += (x % 3 === 2) ? 'd' : '1';
			}
			rows.push(row);
		}
		out.push({ face, mirror_pair: false, rows, legend: { '.': 'skip', ...legend } });
	}
	return out;
}
