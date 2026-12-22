// Module 1: Smilodon head, muzzle, nose, jaw, saber fangs (all 6 sides!), ears & cheek ruffs — ALL 42 unique adult UV faces
// V6 Pass 2: BOLD crisp horizontal cream & espresso tiger cheek-ruff bars (zero chaotic speckles!) + clean russet longitudinal crown stripes!
export const HEAD_MOUTH_FANGS_FACES = [
	// ── head1 (7x7x6 -> north/south 7x7, east/west 6x7, up/down 7x6) ──
	// north (binocular corner-wrapping eyes: W at (0,1)/(6,1), E at (0,2)/(6,2) + fierce russet tabby brow + wet red mouth roof!)
	{
		face: 'head1:north',
		mirror_pair: false,
		rows: [
			'd12D21d',
			'W12D21W',
			'E21d12E',
			'2223222',
			'12C4C21',
			'CbTTtbC',
			'CbTtTbC',
		],
	},
	// east (6x7, mirror_pair:true, lx=5 FRONT touching head1:north left!) — clean bold horizontal cream & espresso cheek tiger bars uniting with poofsR!
	{
		face: 'head1:east',
		mirror_pair: true,
		rows: [
			'0R1d1d',
			'11d1IE',
			'dd21AE',
			'112221',
			'dddd2C',
			'bBbbBC',
			'dddBQQ',
		],
	},
	// up (7x6, clean bold longitudinal cinnamon-russet & dark espresso crown stripes!)
	{
		face: 'head1:up',
		mirror_pair: false,
		rows: [
			'1d0R0d1',
			'1d0R0d1',
			'1m0R0m1',
			'1d0R0d1',
			'1d0R0d1',
			'1m101m1',
		],
	},
	// down (7x6, calm sunlit cream throat/jaw base)
	{
		face: 'head1:down',
		mirror_pair: false,
		rows: [
			'cCbbbCc',
			'CbBBBBc',
			'bBQQQBb',
			'bBQQQBb',
			'CbBBBBc',
			'cCbbbCc',
		],
	},
	// south (7x7, crisp bold horizontal nape tiger bars tying ears & cheek ruffs seamlessly!)
	{
		face: 'head1:south',
		mirror_pair: false,
		rows: [
			'0d1R1d0',
			'112R211',
			'ddm1mdd',
			'2223222',
			'ddd1ddd',
			'cCbbbCc',
			'CbBQBbC',
		],
	},

	// ── head2 (5x5x5 -> all 6 faces 5x5) ──
	{ face: 'head2:north', mirror_pair: false, rows: ['0KkK0', 'bNNNb', 'ckNkc', 'CbKbC', 'CbQBC'] },
	{ face: 'head2:east',  mirror_pair: true,  rows: ['01KNk', '112Nb', '22Cbb', 'CbBBQ', '2cbBQ'] },
	{ face: 'head2:up',    mirror_pair: false, rows: ['11011', '02K20', '1KNK1', '1KNK1', '0kNk0'] },
	// down (5x5, FULL WET RED UPPER PALATE + 4 WHITE UPPER TEETH! ly=4 FRONT tip)
	{ face: 'head2:down',  mirror_pair: false, rows: ['wxxxw', 'tTTht', 'tThTt', 'tTTTt', 'wtTTw'] },
	{ face: 'head2:south', mirror_pair: false, rows: ['01110', '12221', '02220', '4CbC4', 'CbBBc'] },

	// ── nose (3x2x1 -> ALL 6 FACES shaded charcoal leather!) ──
	{ face: 'nose:north', mirror_pair: false, rows: ['NkK', 'nNn'] },
	{ face: 'nose:south', mirror_pair: false, rows: ['kNk', 'Nnk'] },
	{ face: 'nose:east',  mirror_pair: true,  rows: ['N', 'n'] },
	{ face: 'nose:up',    mirror_pair: false, rows: ['kKk'] },
	{ face: 'nose:down',  mirror_pair: false, rows: ['nNn'] },

	// ── jaw1 (4x3x6 -> north/south 4x3, east/west 6x3, up/down 4x6) ──
	{ face: 'jaw1:up',    mirror_pair: false, rows: ['xxxx', 'tTTt', 'tTht', 'wThw', 'tTTt', 'wttw'] },
	{ face: 'jaw1:north', mirror_pair: false, rows: ['bwwb', 'cBQc', 'cCCc'] },
	{ face: 'jaw1:south', mirror_pair: false, rows: ['cCCc', 'CbbC', 'cCCc'] },
	{ face: 'jaw1:east',  mirror_pair: true,  rows: ['cCbbBB', '4cCbBQ', '3cCCbC'] },
	{ face: 'jaw1:down',  mirror_pair: false, rows: ['cCCc', 'CbbC', 'bBQB', 'BQQB', 'bBBb', 'cCCc'] },

	// ── teethR / teethL (1x7x2 -> ALL 6 FACES pink gumline -> warm ivory!) ──
	{ face: 'teethR:east',  mirror_pair: true, rows: ['gG', 'GG', 'vF', 'vF', 'VF', 'VF', 'vV'] },
	{ face: 'teethR:west',  mirror_pair: true, rows: ['gG', 'GG', 'vv', 'vV', 'vV', 'VV', 'vv'] },
	{ face: 'teethR:north', mirror_pair: true, rows: ['g', 'G', 'F', 'F', 'F', 'F', 'V'] },
	{ face: 'teethR:south', mirror_pair: true, rows: ['g', 'G', 'v', 'v', 'V', 'V', 'v'] },
	{ face: 'teethR:up',    mirror_pair: true, rows: ['g', 'G'] },
	{ face: 'teethR:down',  mirror_pair: true, rows: ['v', 'V'] },

	// ── earR / earL (3x3x1) ──
	{ face: 'earR:north', mirror_pair: false, rows: ['DdD', 'CBB', 'CQB'] },
	{ face: 'earR:south', mirror_pair: false, rows: ['DDD', 'dmR', '012'] },
	{ face: 'earR:east',  mirror_pair: true,  rows: ['D', 'd', '1'] },
	{ face: 'earR:west',  mirror_pair: true,  rows: ['D', 'm', '2'] },
	{ face: 'earR:up',    mirror_pair: false, rows: ['DdD'] },
	{ face: 'earR:down',  mirror_pair: false, rows: ['1R1'] },

	// ── poofsR / poofsL (5x7x3) — V6 Pass 2: BOLD notched cream & espresso tiger cheek-ruff bars (2-tone depth, zero speckle chaos!) ──
	{
		face: 'poofsR:north',
		mirror_pair: true,
		rows: [
			'12221',
			'ddmmd',
			'23332',
			'cCbbC',
			'ddmdd',
			'CbBBb',
			'mmddd',
		],
	},
	{
		face: 'poofsR:south',
		mirror_pair: true,
		rows: [
			'01210',
			'ddmmd',
			'12321',
			'4cCC4',
			'ddmdd',
			'cCbbC',
			'dmmmd',
		],
	},
	{
		face: 'poofsR:east',
		mirror_pair: true,
		rows: ['011', 'dmd', '122', 'cCb', 'ddd', 'Cbb', 'dmd'],
	},
	{
		face: 'poofsR:west',
		mirror_pair: true,
		rows: ['121', 'dmd', '232', 'CbC', 'mdd', 'bQB', 'dmd'],
	},
	{ face: 'poofsR:up',   mirror_pair: true, rows: ['01110', '1R211', '01110'] },
	{ face: 'poofsR:down', mirror_pair: true, rows: ['cCCbc', 'CbBBc', 'bBQBb'] },
];
