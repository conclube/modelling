// Module 1: Smilodon head, muzzle, nose, jaw, saber fangs (all 6 sides!), ears & cheek ruffs (ALL 42 unique adult UV faces!)
export const HEAD_MOUTH_FANGS_FACES = [
	// ── head1 (7x7x6 -> north/south 7x7, east/west 6x7, up/down 7x6) ──
	// north (binocular corner-wrapping eyes: W at (0,1)/(6,1), E at (0,2)/(6,2) + tabby brow + wet red mouth roof!)
	{
		face: 'head1:north',
		mirror_pair: false,
		rows: [
			'd21D12d',
			'W12D21W',
			'E21d12E',
			'2122212',
			'12C3C21',
			'CbTTtbC',
			'CbTtTbC',
		],
	},
	// east (6x7, mirror_pair:true, lx=5 FRONT touching head1:north left!)
	{
		face: 'head1:east',
		mirror_pair: true,
		rows: [
			'121d2d',
			'21d1IE',
			'd212AE',
			'212121',
			'12d22C',
			'2bbCbC',
			'12CbBQ',
		],
	},
	// up (7x6, fierce longitudinal feline brow-to-nape stripes — matches Head Top-Down cleanly!)
	{
		face: 'head1:up',
		mirror_pair: false,
		rows: [
			'1m212m1',
			'1m212m1',
			'2e212e2',
			'1m212m1',
			'1m212m1',
			'1m2e2m1',
		],
	},
	// down (7x6, 3-tone warm sunlit cream throat/jaw base)
	{
		face: 'head1:down',
		mirror_pair: false,
		rows: [
			'cCbbbCc',
			'CbBBBbc',
			'bBQQQBb',
			'bBQQQBb',
			'CbBBBbc',
			'cCbbbCc',
		],
	},
	// south (7x7, horizontal nape tiger stripes tying ears & cheek ruffs together!)
	{
		face: 'head1:south',
		mirror_pair: false,
		rows: [
			'1m121m1',
			'1222221',
			'mm121mm',
			'2223222',
			'1222221',
			'cC222Cc',
			'CbBBBbC',
		],
	},

	// ── head2 (5x5x5 -> all 6 faces 5x5) ──
	// north (soft warm taupe-grey snout bridge + bright cream whisker pads!)
	{
		face: 'head2:north',
		mirror_pair: false,
		rows: [
			'1KkK1',
			'bNNNb',
			'ckNkc',
			'CbKbC',
			'CbQBC',
		],
	},
	// east (lx=4 FRONT touching head2:north left)
	{
		face: 'head2:east',
		mirror_pair: true,
		rows: [
			'12KNk',
			'212Nb',
			'22Cbb',
			'CbBBQ',
			'2cbBQ',
		],
	},
	// up (5x5)
	{
		face: 'head2:up',
		mirror_pair: false,
		rows: [
			'12221',
			'21K12',
			'1KNK1',
			'1KNK1',
			'1kNk1',
		],
	},
	// down (5x5, FULL WET RED UPPER PALATE + 4 WHITE UPPER TEETH! ly=4 FRONT tip)
	{
		face: 'head2:down',
		mirror_pair: false,
		rows: [
			'wxxxw',
			'tTTht',
			'tThTt',
			'tTTTt',
			'wtTTw',
		],
	},
	// south (5x5, shaded snout backing)
	{
		face: 'head2:south',
		mirror_pair: false,
		rows: [
			'12221',
			'22322',
			'12221',
			'cCbCc',
			'CbBBc',
		],
	},

	// ── nose (3x2x1 -> north/south 3x2, east/west 1x2, up/down 3x1) — ALL 6 FACES shaded charcoal leather! ──
	{ face: 'nose:north', mirror_pair: false, rows: ['NkK', 'nNn'] },
	{ face: 'nose:south', mirror_pair: false, rows: ['kNk', 'Nnk'] },
	{ face: 'nose:east',  mirror_pair: true,  rows: ['N', 'n'] },
	{ face: 'nose:up',    mirror_pair: false, rows: ['kKk'] },
	{ face: 'nose:down',  mirror_pair: false, rows: ['nNn'] },

	// ── jaw1 (4x3x6 -> north/south 4x3, east/west 6x3, up/down 4x6) ──
	// up (4x6, ly=5 FRONT tip -> WET FLESHY-RED TONGUE + WHITE LOWER TEETH!)
	{
		face: 'jaw1:up',
		mirror_pair: false,
		rows: [
			'xxxx',
			'tTTt',
			'tTht',
			'wThw',
			'tTTt',
			'wttw',
		],
	},
	{ face: 'jaw1:north', mirror_pair: false, rows: ['bwwb', 'cBQc', 'cCCc'] },
	{ face: 'jaw1:south', mirror_pair: false, rows: ['cCCc', 'CbbC', 'cCCc'] },
	// east (6x3, 3-tone warm hue-shifted cream jawline — NEVER 1 flat color!)
	{
		face: 'jaw1:east',
		mirror_pair: true,
		rows: [
			'cCCbbB',
			'4cCbbB',
			'3cCCbC',
		],
	},
	// down (4x6, 3-tone warm cream underside)
	{
		face: 'jaw1:down',
		mirror_pair: false,
		rows: [
			'cCCc',
			'CbbC',
			'bBBb',
			'BQQB',
			'bBBb',
			'cCCc',
		],
	},

	// ── teethR / teethL (1x7x2 -> north/south 1x7, east/west 2x7, up/down 1x2) — ALL 6 FACES pink gumline -> warm ivory! ──
	// Paint BOTH east (outer) AND west (inner!) explicitly with mirror_pair:true!
	{ face: 'teethR:east',  mirror_pair: true, rows: ['gG', 'GG', 'vF', 'vF', 'VF', 'VF', 'vV'] },
	{ face: 'teethR:west',  mirror_pair: true, rows: ['gG', 'GG', 'vv', 'vV', 'vV', 'VV', 'vv'] },
	{ face: 'teethR:north', mirror_pair: true, rows: ['g', 'G', 'F', 'F', 'F', 'F', 'V'] },
	{ face: 'teethR:south', mirror_pair: true, rows: ['g', 'G', 'v', 'v', 'V', 'V', 'v'] },
	{ face: 'teethR:up',    mirror_pair: true, rows: ['g', 'G'] },
	{ face: 'teethR:down',  mirror_pair: true, rows: ['v', 'V'] },

	// ── earR / earL (3x3x1 -> north/south 3x3, east/west 1x3, up/down 3x1) ──
	{ face: 'earR:north', mirror_pair: false, rows: ['DdD', 'CBB', 'CQ B'.replace(' ', '')] },
	// south (3x3, dark espresso tip fading smoothly to warm golden base!)
	{ face: 'earR:south', mirror_pair: false, rows: ['DDD', 'dm1', '123'] },
	{ face: 'earR:east',  mirror_pair: true,  rows: ['D', 'd', '2'] },
	{ face: 'earR:west',  mirror_pair: true,  rows: ['D', 'm', '3'] },
	{ face: 'earR:up',    mirror_pair: false, rows: ['DdD'] },
	{ face: 'earR:down',  mirror_pair: false, rows: ['121'] },

	// ── poofsR / poofsL (5x7x3 -> north/south 5x7, east/west 3x7, up/down 5x3) — ALL 4 vertical sides wrapped in 2px horizontal tiger bars! ──
	{
		face: 'poofsR:north',
		mirror_pair: true,
		rows: ['22222', 'ddddd', '22332', '22222', 'mmmmm', 'CCbbC', 'bBQBb'],
	},
	{
		face: 'poofsR:south',
		mirror_pair: true,
		rows: ['12221', 'ddddd', '22222', '12321', 'ddddd', 'cCCbc', 'CbBBc'],
	},
	{
		face: 'poofsR:east',
		mirror_pair: true,
		rows: ['121', 'ddd', '221', '212', 'mmm', 'CbC', 'bBb'],
	},
	{
		face: 'poofsR:west',
		mirror_pair: true,
		rows: ['222', 'ddd', '232', '222', 'mmm', 'CbC', 'bQb'],
	},
	{
		face: 'poofsR:up',
		mirror_pair: true,
		rows: ['12221', '22322', '12221'],
	},
	{
		face: 'poofsR:down',
		mirror_pair: true,
		rows: ['cCCbc', 'CbBBc', 'bBQBb'],
	},
];
