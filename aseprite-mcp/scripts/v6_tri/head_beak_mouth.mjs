// Module 1: Triceratops head, beak & lower beak — ALL 18 unique UV faces (V6: organic non-striped rear skull & cheek mottling!)
export const HEAD_BEAK_MOUTH_FACES = [
	// ── head (8x8x6 -> north/south 8x8, east/west 6x8, up/down 8x6) ──
	// east (lx=0 FRONT touching head:north right & beak)
	{
		face: 'head:east',
		mirror_pair: true,
		rows: [
			'12z121',
			'rRFf20',
			'RePDr2',
			'RPPIr1',
			'rfaRz3',
			'34z5Z4',
			'67Z876',
			'9ABBA9',
		],
	},
	// north (8x8, occluded center behind beak; organic brow + rose corner wrap + warm bone chin!)
	{
		face: 'head:north',
		mirror_pair: false,
		rows: [
			'10212101',
			'r21z321r',
			'R132z32R',
			'R2z3231R',
			'rz43Z4zr',
			'5Z676Z65',
			'879AA897',
			'ABCBBCBA',
		],
	},
	// up (8x6, angled supraorbital crimson-rose brow stripes flaring diagonally toward the horns!)
	{
		face: 'head:up',
		mirror_pair: false,
		rows: [
			'12222221',
			'2rR11Rr2',
			'2fa22af2',
			'1Fs11sF1',
			'1RF11FR1',
			'11211211',
		],
	},
	// down (8x6, softly dappled warm bone-cream throat underside)
	{
		face: 'head:down',
		mirror_pair: false,
		rows: [
			'89ABA9A8',
			'9ABCBBA9',
			'ABCCBCBA',
			'ACBBCCBA',
			'9BABAB98',
			'8A9AA989',
		],
	},
	// south (8x8, organically mottled rear skull with vertical-diagonal folds — zero horizontal bars!)
	{
		face: 'head:south',
		mirror_pair: false,
		rows: [
			'10210211',
			'021z21z2',
			'2z312z31',
			'324z3242',
			'4z54z354',
			'657Z6756',
			'8798A978',
			'9AB9AB8A',
		],
	},

	// ── beak (6x6x10 -> north/south 6x6, east/west 10x6, up/down 6x10) ──
	// east (lx=0 BACK touching head, lx=9 FRONT tip)
	{
		face: 'beak:east',
		mirror_pair: true,
		rows: [
			'rRFfaKnnnn',
			'RFabbaKnnK',
			'faSfaRKKnk',
			'rRz4kbKkkb',
			'6Z89bkKKkb',
			'9AB9bbbbbb',
		],
	},
	// north (6x6, hue-shifted 5-tone dark slate beak tip H17°->H30° with subtle vertical bevel!)
	{
		face: 'beak:north',
		mirror_pair: false,
		rows: [
			'kKNNKk',
			'kKnnKk',
			'kKnnKk',
			'kkKKkk',
			'bkkkkb',
			'bbbbbb',
		],
	},
	// up (6x10, ly=0 BACK touching head, ly=9 FRONT tip -> crimson nostril ridges + pale horn-base trim!)
	{
		face: 'beak:up',
		mirror_pair: false,
		rows: [
			'12z321',
			'213232',
			'121z21',
			'r2121r',
			'Rf22fR',
			'FaKKaF',
			'rknnkR',
			'kNGGNk',
			'kKnnKk',
			'kKNNKk',
		],
	},
	// down (6x10, FULL WET RED UPPER PALATE + WHITE CHEEK TEETH along both edges! ly=9 FRONT tip)
	{
		face: 'beak:down',
		mirror_pair: false,
		rows: [
			'kvvvvk',
			'WVTTVW',
			'WVttVW',
			'WVTTVW',
			'WVttVW',
			'WVTTVW',
			'wtTTtw',
			'kVTTVk',
			'kkVVkk',
			'bbbbbb',
		],
	},
	// south (6x6, mottled rear beak transition meeting head:north)
	{
		face: 'beak:south',
		mirror_pair: false,
		rows: [
			'120211',
			'21z212',
			'132321',
			'3z4342',
			'6Z7675',
			'879A89',
		],
	},

	// ── beakbottom (4x2x10 -> north/south 4x2, east/west 10x2, up/down 4x10) ──
	{
		face: 'beakbottom:east',
		mirror_pair: true,
		rows: [
			'bbbkkKKnNk',
			'9AB98Z7kkb',
		],
	},
	{
		face: 'beakbottom:north',
		mirror_pair: false,
		rows: [
			'kNNk',
			'kKKk',
		],
	},
	{
		face: 'beakbottom:south',
		mirror_pair: false,
		rows: [
			'7Z87',
			'9AB9',
		],
	},
	// up (4x10, FULL WET RED TONGUE + WHITE LOWER CHEEK TEETH! ly=9 FRONT tip)
	{
		face: 'beakbottom:up',
		mirror_pair: false,
		rows: [
			'vvvv',
			'WTTW',
			'WTtW',
			'WTTW',
			'WTtW',
			'WTTW',
			'VtTV',
			'ktTk',
			'kVVk',
			'bbbb',
		],
	},
	// down (4x10, warm bone-cream chin meeting a crisp dark charcoal beak V-wedge at front!)
	{
		face: 'beakbottom:down',
		mirror_pair: false,
		rows: [
			'ABBA',
			'BCCB',
			'BCBC',
			'CBBC',
			'BCCB',
			'ABBA',
			'kBAk',
			'kKKk',
			'bKKb',
			'bbbb',
		],
	},
];
