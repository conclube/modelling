// Module 2: Triceratops frill (front, shaded back, beveled crimson edges!) & hue-shifted keratin horns (ALL 30 unique faces!)
export const FRILL_HORNS_FACES = [
	// ── frill center panel (4x7x1 -> 8x14, 2x14, 8x2) ──
	{
		face: 'frill:north',
		mirror_pair: false,
		rows: [
			'2oOGGOo2',
			'122oo221',
			'1r2OO2r1',
			'rf1oo1fr',
			'RF2OO2FR',
			'Fa1oo1aF',
			'as2OO2sa',
			'Fa1oo1aF',
			'RF2OO2FR',
			'rf1oo1fr',
			'1r2OO2r1',
			'121oo121',
			'12233221',
			'01122110',
		],
	},
	// frill:south (8x14, subtle calm mottled dark-umber frill back — NO pillow bullseye!)
	{
		face: 'frill:south',
		mirror_pair: false,
		rows: [
			'11211211',
			'12112121',
			'21221212',
			'12122121',
			'11211211',
			'21212121',
			'12121212',
			'11221121',
			'21122112',
			'12112121',
			'11211211',
			'21212121',
			'11211211',
			'01122110',
		],
	},
	// frill:east / west (2x14, glowing multi-tone hue-shifted crimson-to-umber beveled thickness edges!)
	{
		face: 'frill:east',
		mirror_pair: true,
		rows: [
			'Gg', 'o1', 'r2', 'fR', 'Fa', 'as', 'sS', 'as', 'Fa', 'fR', 'r2', '12', '21', '10',
		],
	},
	{
		face: 'frill:up',
		mirror_pair: false,
		rows: [
			'2oOGGOo2',
			'122oo221',
		],
	},
	{
		face: 'frill:down',
		mirror_pair: false,
		rows: [
			'12233221',
			'01122110',
		],
	},

	// ── frillL / frillR wings (5x6x1 -> 10x12, 2x12, 10x2; north/south/up/down shared!) ──
	// frillL:north (lx=0 OUTER rim, lx=9 INNER seam touching frill:north)
	{
		face: 'frillL:north',
		mirror_pair: false,
		rows: [
			'GooGoGooGo',
			'O122112211',
			'g12rRRrrR2',
			'o1rfFFaFFf',
			'G1RFasSSbF',
			'o1RFasbbSF',
			'g1rfFFaFFr',
			'o12rRRfRRr',
			'G112rrRRr1',
			'o1222rRr21',
			'g122122121',
			'o111111111',
		],
	},
	// frillL:south (10x12, subtle calm mottled dark-umber frill back!)
	{
		face: 'frillL:south',
		mirror_pair: false,
		rows: [
			'o121121211',
			'1212212121',
			'1121121121',
			'2121212112',
			'1211211221',
			'1122121211',
			'2112112121',
			'1212212112',
			'1121121121',
			'2121212121',
			'1121121121',
			'0111221110',
		],
	},
	// frillL:east (2x12, inner bevel — glowing crimson-to-umber gradient!)
	{
		face: 'frillL:east',
		mirror_pair: true,
		rows: [
			'o1', '12', 'rR', 'fF', 'aS', 'sS', 'aF', 'Rr', 'r2', '21', '12', '10',
		],
	},
	// frillL:west (2x12, outer osteoderm scalloped edge!)
	{
		face: 'frillL:west',
		mirror_pair: true,
		rows: [
			'Go', 'O1', 'g1', 'o1', 'G1', 'o1', 'g1', 'o1', 'G1', 'o1', 'g1', 'o1',
		],
	},
	{
		face: 'frillL:up',
		mirror_pair: false,
		rows: [
			'GooGoGooGo',
			'O122112211',
		],
	},
	{
		face: 'frillL:down',
		mirror_pair: false,
		rows: [
			'o122222211',
			'0111221110',
		],
	},

	// ── leftHorn1 / rightHorn1 (1x2x3 -> 2x4, 6x4, 2x6) — dark sheath AT HEAD SOCKET (lx=5!), cool mauve flowing forward to leftHorn2 (lx=0!) ──
	{
		face: 'leftHorn1:east',
		mirror_pair: true,
		rows: [
			'UuqQjh',
			'uQqQjh',
			'qQqjjh',
			'qjjhhh',
		],
	},
	{
		face: 'leftHorn1:west',
		mirror_pair: true,
		rows: [
			'UuqQjh',
			'uQqQjh',
			'qQqjjh',
			'qjjhhh',
		],
	},
	{
		face: 'leftHorn1:north',
		mirror_pair: true,
		rows: [
			'YY',
			'UU',
			'uu',
			'QQ',
		],
	},
	{
		face: 'leftHorn1:south',
		mirror_pair: true,
		rows: [
			'jh',
			'hj',
			'hh',
			'1h',
		],
	},
	{
		face: 'leftHorn1:up',
		mirror_pair: true,
		rows: [
			'hh',
			'jj',
			'qQ',
			'uU',
			'UU',
			'YY',
		],
	},
	{
		face: 'leftHorn1:down',
		mirror_pair: true,
		rows: [
			'hh',
			'hj',
			'jj',
			'qq',
			'QQ',
			'uu',
		],
	},

	// ── leftHorn2 / rightHorn2 (1x1x5 -> 2x2, 10x2, 2x10) — continuous cool dusty mauve keratin tapering smoothly! ──
	{
		face: 'leftHorn2:east',
		mirror_pair: true,
		rows: [
			'qQuuUUUYYY',
			'jjqqQQuuUU',
		],
	},
	{
		face: 'leftHorn2:west',
		mirror_pair: true,
		rows: [
			'qQuuUUUYYY',
			'jjqqQQuuUU',
		],
	},
	{
		face: 'leftHorn2:north',
		mirror_pair: true,
		rows: [
			'YY',
			'UU',
		],
	},
	{
		face: 'leftHorn2:south',
		mirror_pair: true,
		rows: [
			'Qq',
			'jq',
		],
	},
	{
		face: 'leftHorn2:up',
		mirror_pair: true,
		rows: ['qq', 'QQ', 'uu', 'uu', 'UU', 'UU', 'UU', 'YY', 'YY', 'YY'],
	},
	{
		face: 'leftHorn2:down',
		mirror_pair: true,
		rows: ['jj', 'jj', 'qq', 'qq', 'QQ', 'QQ', 'uu', 'uu', 'UU', 'UU'],
	},

	// ── noseHorn (1x1x2 -> 2x2, 4x2, 2x4) — dark slate sheath blending into pale mauve keratin! ──
	{
		face: 'noseHorn:east',
		mirror_pair: true,
		rows: [
			'jqUY',
			'hjqQ',
		],
	},
	{
		face: 'noseHorn:north',
		mirror_pair: false,
		rows: [
			'UY',
			'qQ',
		],
	},
	{
		face: 'noseHorn:south',
		mirror_pair: false,
		rows: [
			'jh',
			'hj',
		],
	},
	{
		face: 'noseHorn:up',
		mirror_pair: false,
		rows: [
			'hh',
			'jq',
			'uU',
			'YY',
		],
	},
	{
		face: 'noseHorn:down',
		mirror_pair: false,
		rows: [
			'hh',
			'jj',
			'qQ',
			'uu',
		],
	},
];
