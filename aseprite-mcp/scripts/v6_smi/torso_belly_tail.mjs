// Module 2: Smilodon torso, neck, bobtail & tapered dorsal mane tufts — ALL unique faces
// V6 Pass 2: TRUE CONNECTED 3x3 OPEN JAGUAR ROSETTES (L-hooks, C-rings, J-arcs wrapping warm fur centers!)
//   with breathing 2-3px shaded russet->tawny->gold->honey->cream fur clusters & undulating spotted cream belly!
export const TORSO_BELLY_TAIL_FACES = [
	// ── chest (11x11x12 -> north/south 11x11, east/west 12x11, up/down 11x12) ──
	// Connected open C/J rosettes sitting on rich russet->tawny->gold->honey->cream coat + spots dipping into undulating cream belly!
	{
		face: 'chest:east',
		mirror_pair: true,
		rows: [
			'0R11dd10R11d',
			'1d0d1d01dd2d',
			'0dd112212112',
			'1122dd2232dd',
			'223d1d33d21d',
			'3dd3dd44dd33',
			'4432345c445c',
			'45c5dd5Cc5dB',
			'cCbC4d5BbCmb',
			'CbBCmCCbQBbQ',
			'bBQCbQQBBmbC',
		],
	},
	// north (11x11, luminous sunlit cream chest bib under spotted russet-gold shoulders!)
	{
		face: 'chest:north',
		mirror_pair: false,
		rows: [
			'0R122dd21R0',
			'1dd21112dd1',
			'12d12321d21',
			'22223332222',
			'334d444d433',
			'45cCCbCCc54',
			'5cCbBBBbCc5',
			'cCbBQQQBbCc',
			'cCbBQQQQBbc',
			'CbBQQQQQBbC',
			'cCbbBBBBbbC',
		],
	},
	{
		face: 'chest:south',
		mirror_pair: false,
		rows: [
			'0R1dd22ddR0',
			'10d11111d01',
			'2222dd22222',
			'332d232d233',
			'34334443343',
			'45cCCbCCc54',
			'5cCbbbbbCc5',
			'cCbBQQQBbCc',
			'CbBQQQQBbCc',
			'cCbbBBbbCCc',
			'4ccbbbbcc44',
		],
	},
	// up (11x12, rich warm cinnamon-russet dorsal spine + ASYMMETRIC connected C/J/L rosettes, zero mirror repetition!)
	{
		face: 'chest:up',
		mirror_pair: false,
		rows: [
			'1dd10R01221',
			'1d010R01dm1',
			'11121R11d01',
			'22d10R01112',
			'1md21R12111',
			'11110R02md1',
			'02110R01d10',
			'11dd1R11111',
			'11d10R0dm21',
			'11111R11111',
			'1d020R020d1',
			'21111R11122',
		],
	},
	// down (11x12, calm plush cylindrically shaded sunlit cream belly!)
	{
		face: 'chest:down',
		mirror_pair: false,
		rows: [
			'cCbBQQQBbCc',
			'cCbBQQQBbCc',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'cCbBQQQBbCc',
			'CbBBQQQBBbC',
			'CbBBQQQBBbC',
			'cCbBQQQBbCc',
			'CbBBQQQBBbC',
			'cCbBBBBBbCc',
			'cCCbbbbbCCc',
			'4cCCbbbCCc4',
		],
	},

	// ── basin (9x10x11 -> north/south 9x10, east/west 11x10, up/down 9x11) ──
	// Connected open C/J rosettes + high undulating cream belly with dark edge flecks!
	{
		face: 'basin:east',
		mirror_pair: true,
		rows: [
			'0R1dd20R1dd',
			'111d01111d0',
			'2dd2122dd22',
			'2d1d233d1d3',
			'3333dd44334',
			'445c445c4dd',
			'5cCbC5cC44c',
			'cCbBmd5BbCm',
			'CbBQBbCBQQb',
			'bBQmbBBbQBb',
		],
	},
	{
		face: 'basin:north',
		mirror_pair: false,
		rows: [
			'0R12dd1R0',
			'1011dd101',
			'2dd222dd2',
			'232232232',
			'343444343',
			'45cCCcC54',
			'cCbBBBbCc',
			'CbBQQQBbC',
			'bBQQQQQBb',
			'cCbbBBbCc',
		],
	},
	{
		face: 'basin:south',
		mirror_pair: false,
		rows: [
			'0R1dd1R01',
			'101d01011',
			'2222322dd',
			'234cCc4d2',
			'34cCbbC43',
			'4cCbbBCc4',
			'cCbBQQBbc',
			'cCbBQQBbc',
			'cCbbBBbCc',
			'4ccbbbcc4',
		],
	},
	// up (9x11, glowing russet dorsal spine + asymmetric connected C/J/L rosettes!)
	{
		face: 'basin:up',
		mirror_pair: false,
		rows: [
			'1dd1R1221',
			'1d01R1dm1',
			'1110R01d1',
			'2211R1112',
			'1md0R0111',
			'11d1R1md1',
			'1112R21d1',
			'2111R1122',
			'1dm0R0111',
			'1111R11d1',
			'1221R1111',
		],
	},
	{
		face: 'basin:down',
		mirror_pair: false,
		rows: [
			'CbBQQQBbC',
			'CbBQQQBbC',
			'cCbQQQbbc',
			'CbBQQQBbC',
			'CbBQQQBbC',
			'cCbQQQbbc',
			'CbBQQQBbC',
			'CbBQQQBbC',
			'cCbbBBbCc',
			'cCCbbbCCc',
			'4cCCbbCC4',
		],
	},

	// ── neck (6x8x9 -> north/south 6x8, east/west 9x8, up/down 6x9) ──
	{
		face: 'neck:east',
		mirror_pair: true,
		rows: [
			'0R1dd0R11',
			'111d011dd',
			'2dd2222d1',
			'2d1333322',
			'33344dd45',
			'45cC55d5c',
			'cCbBCcCbB',
			'bBQQBbBQb',
		],
	},
	{
		face: 'neck:north',
		mirror_pair: false,
		rows: ['0R1dd0', '111d01', '2dd222', '334334', 'cC55Cc', 'CbBQBb', 'bBQQBb', 'CbBBbC'],
	},
	{
		face: 'neck:south',
		mirror_pair: false,
		rows: ['0R12R0', '11d0d1', '222R22', '334433', '455544', 'cCbbCc', 'CbBBbC', 'cCbBbC'],
	},
	{
		face: 'neck:up',
		mirror_pair: false,
		rows: ['1ddR11', '1d0R11', '111Rdd', '221R0d', '1ddR11', '11dR12', '111Rdd', '220R11', '111R11'],
	},
	{
		face: 'neck:down',
		mirror_pair: false,
		rows: ['CbQQbC', 'CbQQbC', 'CbQQbC', 'bBQQBb', 'CbQQbC', 'CbQQbC', 'cCBBBc', '4CbBC4', '34cC43'],
	},

	// ── tail (2x5x2 -> all sides 2x5, up/down 2x2) ──
	{ face: 'tail:east',  mirror_pair: true,  rows: ['R1', 'm0', '34', 'd1', 'Dd'] },
	{ face: 'tail:north', mirror_pair: false, rows: ['R1', 'm2', '23', 'd0', 'Dd'] },
	{ face: 'tail:south', mirror_pair: false, rows: ['0R', 'dm', '12', 'dD', 'DD'] },
	{ face: 'tail:up',    mirror_pair: false, rows: ['R1', '0d'] },
	{ face: 'tail:down',  mirror_pair: false, rows: ['dD', 'DD'] },
];

// Erase floating hanging comb cards (maneR/lowermaneR — absent in adult F&A silhouette!) and keep only tiny flush dorsal crest nubs!
export function buildManeFaces(legend) {
	const out = [];
	const specs = [
		{ face: 'maneR:east',      rows: ['........', '........'] },
		{ face: 'maneL:west',      rows: ['........', '........'] },
		{ face: 'lowermaneR:east', rows: ['........', '........', '........', '........'] },
		{ face: 'lowermaneL:west', rows: ['........', '........', '........', '........'] },
		{ face: 'backmaneR:east',  rows: ['............', '..0..R..0...'] },
		{ face: 'backmaneL:west',  rows: ['............', '...0..R..0..'] },
	];
	for (const s of specs) {
		out.push({ face: s.face, mirror_pair: false, rows: s.rows, legend: { '.': 'erase', ...legend } });
	}
	return out;
}
