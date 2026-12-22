// Module 1: Triceratops head, beak & lower beak (ALL 18 unique UV faces, including mouth interior, chin V-wedge & brow stripes!)
export const HEAD_BEAK_MOUTH_FACES = [
	// ── head (8x8x6 -> north/south 8x8, east/west 6x8, up/down 8x6) ──
	// east (lx=0 FRONT touching head:north right & beak)
	{
		face: 'head:east',
		mirror_pair: true,
		rows: [
			'122211',
			'rRFf21',
			'RePDr2',
			'RPPIr2',
			'rfaR23',
			'345434',
			'678876',
			'9ABBA9',
		],
	},
	// north (8x8, occluded center behind beak; clean dark brow + soft rose corner wrap + warm bone chin!)
	{
		face: 'head:north',
		mirror_pair: false,
		rows: [
			'11222211',
			'r123321r',
			'R223322R',
			'R223322R',
			'r234432r',
			'56677665',
			'899AA998',
			'ABCCCCBA',
		],
	},
	// up (8x6, symmetrical crimson-rose brow stripes wrapping cleanly up from the eye sockets onto the crown!)
	{
		face: 'head:up',
		mirror_pair: false,
		rows: [
			'12322321',
			'2rR22Rr2',
			'2fa22af2',
			'2Fs11sF2',
			'1fR11Rf1',
			'11211211',
		],
	},
	// down (8x6, warm bone-cream throat underside compensating Minecraft 0.5x shading!)
	{
		face: 'head:down',
		mirror_pair: false,
		rows: [
			'89AAAA98',
			'9ABBBBA9',
			'ABCCCCBA',
			'ABCCCCBA',
			'9ABBBBA9',
			'89AAAA98',
		],
	},
	// south (8x8, shaded rear skull connecting smoothly into neck & frill!)
	{
		face: 'head:south',
		mirror_pair: false,
		rows: [
			'11122111',
			'12222221',
			'22333322',
			'33444433',
			'44555544',
			'67788776',
			'899AA998',
			'9ABBBBA9',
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
			'rR34kbKkkb',
			'6789bkKKkb',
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
	// up (6x10, ly=0 BACK touching head, ly=9 FRONT tip -> crimson nostril ridges + subtle pale horn-base trim!)
	{
		face: 'beak:up',
		mirror_pair: false,
		rows: [
			'123321',
			'223322',
			'222222',
			'r2222r',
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
	// south (6x6, shaded rear beak transition meeting head:north)
	{
		face: 'beak:south',
		mirror_pair: false,
		rows: [
			'122221',
			'223322',
			'233332',
			'344443',
			'678876',
			'89AA98',
		],
	},

	// ── beakbottom (4x2x10 -> north/south 4x2, east/west 10x2, up/down 4x10) ──
	// east (lx=0 BACK, lx=9 FRONT beak lip)
	{
		face: 'beakbottom:east',
		mirror_pair: true,
		rows: [
			'bbbkkKKnNk',
			'9AB9887kkb',
		],
	},
	// north (4x2)
	{
		face: 'beakbottom:north',
		mirror_pair: false,
		rows: [
			'kNNk',
			'kKKk',
		],
	},
	// south (4x2)
	{
		face: 'beakbottom:south',
		mirror_pair: false,
		rows: [
			'7887',
			'9AA9',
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
			'BCCB',
			'BCCB',
			'BCCB',
			'ABBA',
			'kBAk',
			'kKKk',
			'bKKb',
			'bbbb',
		],
	},
];
