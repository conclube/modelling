// Module 4: Triceratops limbs & feet — ALL 36 unique UV faces (ALL 4 vertical sides including inner leg west/front/back + hip crease up + cushioned sole pads down!)
export const LIMBS_FEET_FACES = [
	// ── leftThigh (2x6x5 -> north/south 4x12, east/west 10x12, up/down 4x10) ──
	{
		face: 'leftThigh:east',
		mirror_pair: true,
		rows: [
			'2211111122',
			'2112222112',
			'3222332223',
			'3343333433',
			'4443214444',
			'4554325544',
			'5552255555',
			'5664352265',
			'6776664376',
			'7732777777',
			'8888889888',
			'99AA99AA99',
		],
	},
	{
		face: 'leftThigh:west',
		mirror_pair: true,
		rows: [
			'2211221122',
			'2222222222',
			'3333333333',
			'4444444444',
			'4554325544',
			'5555435555',
			'6666666666',
			'6777227766',
			'7777437777',
			'8888888888',
			'99AA99AA99',
			'AABBBBBBAA',
		],
	},
	{
		face: 'leftThigh:north',
		mirror_pair: true,
		rows: [
			'2112', '2222', '3333', '3443', '4444', '5215', '5325', '6666', '7777', '8888', '9999', 'AABB',
		],
	},
	{
		face: 'leftThigh:south',
		mirror_pair: true,
		rows: [
			'2112', '2222', '3333', '3443', '4214', '4324', '5555', '6666', '7227', '8438', '9999', 'AABB',
		],
	},
	{
		face: 'leftThigh:up',
		mirror_pair: true,
		rows: [
			'3223', '3223', '2112', '2112', '2112', '3223', '3223', '4334', '5445', '6556',
		],
	},
	{
		face: 'leftThigh:down',
		mirror_pair: true,
		rows: [
			'9AA9', 'ABBA', 'ABBA', 'BCCB', 'BCCB', 'ABBA', 'ABBA', '9AA9', '8998', '7887',
		],
	},

	// ── leftLeg (2x2x5 -> north/south 4x4, east/west 10x4, up/down 4x10) ──
	{
		face: 'leftLeg:east',
		mirror_pair: true,
		rows: [
			'7776777777',
			'7882288888',
			'8994399899',
			'9ABBBBBBAA',
		],
	},
	{
		face: 'leftLeg:west',
		mirror_pair: true,
		rows: [
			'7777776777',
			'8888228888',
			'8998439989',
			'9ABBBBBBAA',
		],
	},
	{
		face: 'leftLeg:north',
		mirror_pair: true,
		rows: ['7777', '8218', '8998', 'ABBA'],
	},
	{
		face: 'leftLeg:south',
		mirror_pair: true,
		rows: ['7777', '8888', '8438', 'ABBA'],
	},
	{
		face: 'leftLeg:up',
		mirror_pair: true,
		rows: ['7667', '7667', '7667', '6556', '6556', '6556', '7667', '7667', '8778', '8778'],
	},
	{
		face: 'leftLeg:down',
		mirror_pair: true,
		rows: ['8998', '9AA9', 'ABBA', 'BCCB', 'BCCB', 'ABBA', 'ABBA', '9AA9', '8998', '7887'],
	},

	// ── leftUpperArm (2x3x2 -> north/south/east/west 4x6, up/down 4x4) ──
	{
		face: 'leftUpperArm:east',
		mirror_pair: true,
		rows: ['2112', '2222', '3333', '4214', '5435', '6776'],
	},
	{
		face: 'leftUpperArm:west',
		mirror_pair: true,
		rows: ['2222', '3333', '4444', '5325', '6666', '7887'],
	},
	{
		face: 'leftUpperArm:north',
		mirror_pair: true,
		rows: ['2112', '2222', '3333', '4444', '5215', '6776'],
	},
	{
		face: 'leftUpperArm:south',
		mirror_pair: true,
		rows: ['2112', '2222', '3213', '4444', '5555', '6776'],
	},
	{
		face: 'leftUpperArm:up',
		mirror_pair: true,
		rows: ['2112', '3223', '4334', '5445'],
	},
	{
		face: 'leftUpperArm:down',
		mirror_pair: true,
		rows: ['7887', '8998', '9AA9', '8998'],
	},

	// ── leftLowerArm (2x2x4 -> north/south 4x4, east/west 8x4, up/down 4x8) ──
	{
		face: 'leftLowerArm:east',
		mirror_pair: true,
		rows: ['67766776', '78438854', '89549989', '9ABBBBAA'],
	},
	{
		face: 'leftLowerArm:west',
		mirror_pair: true,
		rows: ['77777777', '88854888', '99965999', 'ABBBBBAA'],
	},
	{
		face: 'leftLowerArm:north',
		mirror_pair: true,
		rows: ['6776', '7887', '8998', '9AA9'],
	},
	{
		face: 'leftLowerArm:south',
		mirror_pair: true,
		rows: ['6776', '7547', '8998', '9AA9'],
	},
	{
		face: 'leftLowerArm:up',
		mirror_pair: true,
		rows: ['6556', '6556', '7667', '7667', '7667', '8778', '8778', '8778'],
	},
	{
		face: 'leftLowerArm:down',
		mirror_pair: true,
		rows: ['8998', '9AA9', 'ABBA', 'BCCB', 'BCCB', 'ABBA', '9AA9', '8998'],
	},

	// ── leftFoot (3x2x1 -> grounded warm taupe 3-toe dinosaur feet!) ──
	{
		face: 'leftFoot:north',
		mirror_pair: true,
		rows: [
			'788887',
			'899998',
			'979979',
			'979979',
		],
	},
	{
		face: 'leftFoot:south',
		mirror_pair: true,
		rows: [
			'788887',
			'899998',
			'989989',
			'899998',
		],
	},
	{
		face: 'leftFoot:east',
		mirror_pair: true,
		rows: ['78', '89', '97', '97'],
	},
	{
		face: 'leftFoot:west',
		mirror_pair: true,
		rows: ['87', '98', '79', '79'],
	},
	{
		face: 'leftFoot:up',
		mirror_pair: true,
		rows: [
			'788887',
			'899998',
		],
	},
	{
		face: 'leftFoot:down',
		mirror_pair: true,
		rows: [
			'879978',
			'98AA89',
		],
	},

	// ── leftHand (3x2x1 -> grounded warm taupe 3-toe hands!) ──
	{
		face: 'leftHand:north',
		mirror_pair: true,
		rows: [
			'788887',
			'899998',
			'979979',
			'979979',
		],
	},
	{
		face: 'leftHand:south',
		mirror_pair: true,
		rows: [
			'788887',
			'899998',
			'989989',
			'899998',
		],
	},
	{
		face: 'leftHand:east',
		mirror_pair: true,
		rows: ['78', '89', '97', '97'],
	},
	{
		face: 'leftHand:west',
		mirror_pair: true,
		rows: ['87', '98', '79', '79'],
	},
	{
		face: 'leftHand:up',
		mirror_pair: true,
		rows: [
			'788887',
			'899998',
		],
	},
	{
		face: 'leftHand:down',
		mirror_pair: true,
		rows: [
			'879978',
			'98AA89',
		],
	},
];
