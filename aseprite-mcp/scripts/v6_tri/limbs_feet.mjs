// Module 4: Triceratops limbs & feet — ALL 36 unique UV faces (V6 Pass 2: crisp sculptural haunch + organic osteoderm pits + smooth non-striped grounded taupe shins/forearms!)
export const LIMBS_FEET_FACES = [
	// ── leftThigh (2x6x5 -> north/south 4x12, east/west 10x12, up/down 4x10) ──
	// west (OUTER VISIBLE! 10x12, lx=0=BACK/south, lx=9=FRONT/north)
	// Sweeping diagonal dark muscular haunch + warm sunlit rear ridge + crisp small osteoderm pits!
	{
		face: 'leftThigh:west',
		mirror_pair: true,
		rows: [
			'4322111223',
			'5432212234',
			'6242122344',
			'6543211214',
			'5644210122',
			'6434210123',
			'6523211213',
			'7655322123',
			'7654232214',
			'8762432345',
			'8776543456',
			'9887654566',
		],
	},
	// east (INNER, 10x12, lx=0=FRONT/north, lx=9=BACK/south — horizontally flipped from west, 1 step deeper under belly!)
	{
		face: 'leftThigh:east',
		mirror_pair: true,
		rows: [
			'2111011223',
			'3211011234',
			'4321101245',
			'3121102345',
			'1210123454',
			'2110123435',
			'2121123445',
			'2122234556',
			'3222324556',
			'4322345667',
			'5433456677',
			'5544567788',
		],
	},
	// north (FRONT, 4x12, wraps anterior dark haunch!)
	{
		face: 'leftThigh:north',
		mirror_pair: true,
		rows: [
			'3223', '4334', '4434', '4323', '2212', '3212', '3223', '3223', '4324', '5435', '6546', '6556',
		],
	},
	// south (BACK, 4x12, grounded warm taupe rear thigh — no white rim!)
	{
		face: 'leftThigh:south',
		mirror_pair: true,
		rows: [
			'4334', '5445', '5455', '6545', '5456', '6556', '6566', '7657', '7667', '8768', '8778', '9889',
		],
	},
	{
		face: 'leftThigh:up',
		mirror_pair: true,
		rows: ['3223', '2112', '3223', '2112', '3223', '4334', '3223', '4334', '5445', '6556'],
	},
	{
		face: 'leftThigh:down',
		mirror_pair: true,
		rows: ['8998', '9AA9', 'ABBA', 'BCCB', 'BCCB', 'ABBA', 'ABBA', '9AA9', '8998', '7887'],
	},

	// ── leftLeg (2x2x5 -> north/south 4x4, east/west 10x4, up/down 4x10) ──
	// Dappled organic warm-taupe shin with gentle knee/calf tonal wrap & subtle 1px hide pits — ZERO vertical/horizontal stripes!
	{
		face: 'leftLeg:west',
		mirror_pair: true,
		rows: [
			'656Z545434',
			'6Z56456545',
			'7675Z656Z6',
			'8768767567',
		],
	},
	{
		face: 'leftLeg:east',
		mirror_pair: true,
		rows: [
			'434545Z656',
			'54565465Z6',
			'6Z656Z5767',
			'7657678678',
		],
	},
	{ face: 'leftLeg:north', mirror_pair: true, rows: ['4454', '5455', '6566', '7677'] },
	{ face: 'leftLeg:south', mirror_pair: true, rows: ['5565', '6566', '7677', '8788'] },
	{ face: 'leftLeg:up',    mirror_pair: true, rows: ['6556', '6556', '6556', '5445', '5445', '5445', '6556', '6556', '7667', '7667'] },
	{ face: 'leftLeg:down',  mirror_pair: true, rows: ['8998', '9AA9', 'ABBA', 'BCCB', 'BCCB', 'ABBA', '9AA9', '8998', '7887', '7887'] },

	// ── leftUpperArm (2x3x2 -> north/south/east/west 4x6, up/down 4x4) ──
	// Sculpted shoulder shadow + warm front deltoid + intentional tiny elbow crease!
	{
		face: 'leftUpperArm:west',
		mirror_pair: true,
		rows: ['2122', '3223', '4344', '3224', '4355', '6566'],
	},
	{
		face: 'leftUpperArm:east',
		mirror_pair: true,
		rows: ['2212', '3223', '4434', '4223', '5534', '6656'],
	},
	{ face: 'leftUpperArm:north', mirror_pair: true, rows: ['3233', '4344', '5455', '5445', '6566', '7677'] },
	{ face: 'leftUpperArm:south', mirror_pair: true, rows: ['2122', '3212', '3223', '2123', '4344', '6556'] },
	{ face: 'leftUpperArm:up',    mirror_pair: true, rows: ['2112', '3223', '4334', '5445'] },
	{ face: 'leftUpperArm:down',  mirror_pair: true, rows: ['7887', '8998', '9AA9', '8998'] },

	// ── leftLowerArm (2x2x4 -> north/south 4x4, east/west 8x4, up/down 4x8) ──
	// Dappled organic warm-taupe forearm with subtle hide texture & joint fold — ZERO horizontal/vertical stripes!
	{
		face: 'leftLowerArm:west',
		mirror_pair: true,
		rows: [
			'565Z4534',
			'6Z565456',
			'76Z56765',
			'87687678',
		],
	},
	{
		face: 'leftLowerArm:east',
		mirror_pair: true,
		rows: [
			'4354Z565',
			'654565Z6',
			'56765Z67',
			'87678678',
		],
	},
	{ face: 'leftLowerArm:north', mirror_pair: true, rows: ['5455', '6566', '7677', '8788'] },
	{ face: 'leftLowerArm:south', mirror_pair: true, rows: ['5565', '6566', '7677', '8788'] },
	{ face: 'leftLowerArm:up',    mirror_pair: true, rows: ['6556', '6556', '6556', '7667', '7667', '7667', '7667', '8778'] },
	{ face: 'leftLowerArm:down',  mirror_pair: true, rows: ['8998', '9AA9', 'ABBA', 'BCCB', 'BCCB', 'ABBA', '9AA9', '8998'] },

	// ── leftFoot (3x2x1 -> grounded warm taupe 3-toe dinosaur feet!) ──
	{ face: 'leftFoot:north', mirror_pair: true, rows: ['677776', '788887', '868868', '868868'] },
	{ face: 'leftFoot:south', mirror_pair: true, rows: ['677776', '788887', '878878', '788887'] },
	{ face: 'leftFoot:east',  mirror_pair: true, rows: ['67', '78', '86', '86'] },
	{ face: 'leftFoot:west',  mirror_pair: true, rows: ['76', '87', '68', '68'] },
	{ face: 'leftFoot:up',    mirror_pair: true, rows: ['677776', '788887'] },
	{ face: 'leftFoot:down',  mirror_pair: true, rows: ['768867', '879978'] },

	// ── leftHand (3x2x1 -> grounded warm taupe 3-toe hands!) ──
	{ face: 'leftHand:north', mirror_pair: true, rows: ['677776', '788887', '868868', '868868'] },
	{ face: 'leftHand:south', mirror_pair: true, rows: ['677776', '788887', '878878', '788887'] },
	{ face: 'leftHand:east',  mirror_pair: true, rows: ['67', '78', '86', '86'] },
	{ face: 'leftHand:west',  mirror_pair: true, rows: ['76', '87', '68', '68'] },
	{ face: 'leftHand:up',    mirror_pair: true, rows: ['677776', '788887'] },
	{ face: 'leftHand:down',  mirror_pair: true, rows: ['768867', '879978'] },
];
