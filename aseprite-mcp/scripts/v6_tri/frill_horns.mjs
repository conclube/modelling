// Module 2: Triceratops frill & hue-shifted keratin horns — ALL 30 unique faces (V6: organic dark inner crescent notch + non-checkerboard mottled leather back!)
export const FRILL_HORNS_FACES = [
	// ── frill center panel (4x7x1 -> 8x14, 2x14, 8x2) ──
	{
		face: 'frill:north',
		mirror_pair: false,
		rows: [
			'2oOGGOo2',
			'1z2oo121',
			'1r2OO2r0',
			'rf1oo1fr',
			'RFzOOzFR',
			'Fa1oo1aF',
			'as2OO2sa',
			'Fa1oo1aF',
			'RF2OO2FR',
			'rf1oo1fr',
			'0r2OO1r1',
			'12z0o210',
			'1z23z211',
			'01021200',
		],
	},
	// frill:south (8x14, calm matte dark-umber leather back — balanced 0/1/2/z organic hide, <48% top1, zero checkerboard!)
	{
		face: 'frill:south',
		mirror_pair: false,
		rows: [
			'12110212',
			'10221121',
			'2110z211',
			'22011220',
			'01221102',
			'1220z121',
			'21122011',
			'10211221',
			'21102112',
			'120211z1',
			'01211220',
			'12102211',
			'11220112',
			'01012010',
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
			'1223z221',
			'01121210',
		],
	},

	// ── frillL / frillR wings (5x6x1 -> 10x12, 2x12, 10x2; north/south/up/down shared!) ──
	// frillL:north (lx=0 OUTER rim, lx=9 INNER seam touching frill:north)
	// Fixed V5 typo ('b' black beak pixel inside crimson patch) -> organic dark-umber inner notch/crescent feathered cleanly with r/R!
	{
		face: 'frillL:north',
		mirror_pair: false,
		rows: [
			'GooGoGooGo',
			'O12z112z10',
			'g01rRRrR21',
			'o1rfFFaFFr',
			'G1RFasrR1f',
			'o0RFasR0rF',
			'g1rfFFafFR',
			'o12rRRfRRr',
			'G01zrrRRr1',
			'o12z1rRr20',
			'g11212z101',
			'o010110101',
		],
	},
	// frillL:south (10x12, calm matte dark-umber leather back — balanced 0/1/2/z organic hide, <48% top1!)
	{
		face: 'frillL:south',
		mirror_pair: false,
		rows: [
			'o121021210',
			'1022112121',
			'2110z21102',
			'1201220211',
			'2012112120',
			'1120210212',
			'0211z21101',
			'1202112210',
			'2110221021',
			'1021012112',
			'0211201201',
			'0102120100',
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
			'O12z112z10',
		],
	},
	{
		face: 'frillL:down',
		mirror_pair: false,
		rows: [
			'o122z21210',
			'0011021001',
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
