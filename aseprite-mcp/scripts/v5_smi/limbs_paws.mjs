// Module 3: Smilodon forelimbs, hindlimbs & shared cat paws — ALL 30 unique UV faces (ALL 4 vertical sides wrapped + cat paw pads on down + 4-tone rounded paw tops!)
export const LIMBS_PAWS_FACES = [
	// ── upperarmR / upperarmL (5x13x6 -> north/south 5x13, east/west 6x13, up/down 5x6) ──
	{
		face: 'upperarmR:east',
		mirror_pair: true,
		rows: [
			'22dd22', '2d3d22', '22dd22', '222222', '222dd2', '222dd2',
			'2mm222', '2mm222', '222mm2', '222222', '2c222c', 'cCcbCb', 'bBQbbB',
		],
	},
	{
		face: 'upperarmR:west',
		mirror_pair: true,
		rows: [
			'22dd22', '22dd22', '222222', '2mm222', '2mm222', '2222m2',
			'2c222c', 'cCcbCb', 'cCbbBC', 'CbBBbC', 'bBQQBb', 'bBQQBb', 'cCbbCc',
		],
	},
	// Front shoulder! Previously left algorithmic brown mud!
	{
		face: 'upperarmR:north',
		mirror_pair: true,
		rows: [
			'12dd2', '2d3d2', '22dd2', '22222', '2dd22', '2dd22',
			'222mm', '2m2mm', '2mm22', '222c2', 'cCcbC', 'CbBBb', 'bBQBb',
		],
	},
	// Back triceps! Previously left algorithmic brown mud!
	{
		face: 'upperarmR:south',
		mirror_pair: true,
		rows: [
			'1dd22', '1dd22', '22222', '22dd2', '2d3d2', '22dd2',
			'2mm22', '2mm22', '222mm', '2c22c', 'cCcbC', 'CbBBb', 'bBQBb',
		],
	},
	{
		face: 'upperarmR:up',
		mirror_pair: true,
		rows: ['12e21', '22e22', '2ee22', '22222', '22e22', '12221'],
	},
	{
		face: 'upperarmR:down',
		mirror_pair: true,
		rows: ['cCbbC', 'CbBBb', 'bBQQb', 'bBQQb', 'CbBBb', 'cCbbC'],
	},

	// ── lowerarmR / lowerarmL (4x10x5 -> north/south 4x10, east/west 5x10, up/down 4x5) — 3D-aligned 2px wavy tiger bars! ──
	{ face: 'lowerarmR:east',  mirror_pair: true, rows: ['22222', 'ddddd', 'ddddd', '22322', '22222', 'mmmmm', 'mmmmm', 'CCbbC', 'bBQBb', 'bBQBb'] },
	{ face: 'lowerarmR:west',  mirror_pair: true, rows: ['22222', 'ddddd', 'ddddd', '23222', '22222', 'mmmmm', 'mmmmm', 'CCbbC', 'bBQBb', 'bBQBb'] },
	{ face: 'lowerarmR:north', mirror_pair: true, rows: ['2222',  'dddd',  'dddd',  '2322',  '2222',  'mmmm',  'mmmm',  'CbbC',  'BQBB',  'bQBb'] },
	{ face: 'lowerarmR:south', mirror_pair: true, rows: ['2222',  'dddd',  'dddd',  '2232',  '2222',  'mmmm',  'mmmm',  'CbbC',  'BBQB',  'bQBb'] },
	{ face: 'lowerarmR:up',    mirror_pair: true, rows: ['1221', '2e22', '2ee2', '2222', '1221'] },
	{ face: 'lowerarmR:down',  mirror_pair: true, rows: ['cCCc', 'CbBC', 'bQQb', 'CbBC', 'cCCc'] },

	// ── upperlegR / upperlegL (4x12x7 -> north/south 4x12, east/west 7x12, up/down 4x7) ──
	{
		face: 'upperlegR:east',
		mirror_pair: true,
		rows: [
			'22dd222', '2d3d222', '22dd222', '2222dd2', '2222dd2', '2mm2222',
			'2mm2222', '2222mm2', '2222mm2', '2c222c2', 'cCcbCbC', 'bBQbBbb',
		],
	},
	{
		face: 'upperlegR:west',
		mirror_pair: true,
		rows: [
			'22dd222', '22dd222', '2222222', '2mm2222', '2mm2222', '222m222',
			'2c222c2', 'cCcbCbC', 'CbBBbBC', 'bBQQBBb', 'bBQQBBb', 'cCbbbCc',
		],
	},
	{
		face: 'upperlegR:north',
		mirror_pair: true,
		rows: ['1dd2', '2dd2', '2222', '22dd', '22dd', '2mm2', '2mm2', '2222', '2c2c', 'cCCc', 'CbBC', 'bQQb'],
	},
	// Back hamstring! Previously left algorithmic brown mud!
	{
		face: 'upperlegR:south',
		mirror_pair: true,
		rows: ['1dd2', '2d3d', '22dd', '2222', '2dd2', '2dd2', '22mm', '22mm', '2c22', 'cCCc', 'CbBC', 'bQQb'],
	},
	{
		face: 'upperlegR:up',
		mirror_pair: true,
		rows: ['1221', '2ee2', '2ee2', '2222', '2ee2', '2ee2', '1221'],
	},
	{
		face: 'upperlegR:down',
		mirror_pair: true,
		rows: ['4cC4', 'cCCc', 'CbBC', 'bQQb', 'bQQb', 'CbBC', 'cCCc'],
	},

	// ── lowerlegR / lowerlegL (3x10x5 -> north/south 3x10, east/west 5x10, up/down 3x5) ──
	{ face: 'lowerlegR:east',  mirror_pair: true, rows: ['22222', 'ddddd', 'ddddd', '22322', '22222', 'mmmmm', 'mmmmm', 'CCbbC', 'bBQBb', 'bBQBb'] },
	{ face: 'lowerlegR:west',  mirror_pair: true, rows: ['22222', 'ddddd', 'ddddd', '23222', '22222', 'mmmmm', 'mmmmm', 'CCbbC', 'bBQBb', 'bBQBb'] },
	{ face: 'lowerlegR:north', mirror_pair: true, rows: ['222',   'ddd',   'ddd',   '232',   '222',   'mmm',   'mmm',   'CbC',   'BQB',   'bQb'] },
	{ face: 'lowerlegR:south', mirror_pair: true, rows: ['222',   'ddd',   'ddd',   '232',   '222',   'mmm',   'mmm',   'CbC',   'BQB',   'bQb'] },
	{ face: 'lowerlegR:up',    mirror_pair: true, rows: ['121', '2e2', '2e2', '222', '121'] },
	{ face: 'lowerlegR:down',  mirror_pair: true, rows: ['cCc', 'CBC', 'bQb', 'CBC', 'cCc'] },

	// ── handR / handL / footR / footL (5x3x5, SHARED across all 4 paws! -> ALL 6 FACES!) ──
	// north (5x3, sunlit cream with whisper-soft warm-tan toe dividers)
	{
		face: 'handR:north',
		mirror_pair: false,
		rows: ['CbbbC', 'bBQQB', 'QcQcQ'],
	},
	// south (5x3, shaded heel & ankle fur)
	{
		face: 'handR:south',
		mirror_pair: false,
		rows: ['4cCCc', 'cCbbC', '4rCr4'],
	},
	// east & west (5x3, rounded shaded side profiles with golden ankle transition)
	{
		face: 'handR:east',
		mirror_pair: false,
		rows: ['4cCbB', 'cCbBQ', 'rCcbQ'],
	},
	{
		face: 'handR:west',
		mirror_pair: false,
		rows: ['BbCc4', 'QBbCc', 'QbcCr'],
	},
	// up (5x5, 4-tone rounded sunlit cream paw dome brightening toward front toes!)
	{
		face: 'handR:up',
		mirror_pair: false,
		rows: [
			'4cCCc',
			'cCbbC',
			'CbbbC',
			'bBQQB',
			'BQQQB',
		],
	},
	// down (5x5, SYMMETRICAL CAT PAW PAD — rounded central metacarpal pad + soft toe cushion rims framed by sunlit cream fur!)
	{
		face: 'handR:down',
		mirror_pair: false,
		rows: [
			'CrbrC',
			'bPPPb',
			'bPpPb',
			'CPrPC',
			'rbCbr',
		],
	},
];
