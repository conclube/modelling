// Hue-shifted 36-color artist palette for V5 Smilodon (1x crisp 3-ramp + warm-to-cool anatomy ramps)

// Espresso markings (H30..32°)
export const MARK = [
	'#483420', // D: deepest dorsal espresso
	'#563f26', // d: dark flank marking
	'#654c2f', // m: mid warm marking (belly-adjacent)
	'#765937', // e: softest belly-edge marking
];

// Golden coat (H31° -> H40° warm-up shift!)
export const GOLD = [
	'#91693f', // 0: shaded chestnut-gold
	'#9e7848', // 1: deep savanna gold
	'#ac8954', // 2: mid golden coat
	'#b99a62', // 3: lit golden highlight
	'#c7ac72', // 4: warm gold-to-cream bridge
];

// Saturated warm sunlit cream (H43° -> H46°, rising saturation S47% -> 100%!)
export const CREAM = [
	'#d5c08a', // c: cream edge / shadow
	'#e0cf96', // C: mid warm cream
	'#ecdc9f', // b: bright cream
	'#f7e8b3', // B: sunlit chest/paw highlight
	'#fff4cf', // Q: peak luminous belly/chest/toe highlight
];

// Cat paw pad browns (down face toe beans + metacarpal pad)
export const PAD = [
	'#7a6b50', // p: dark paw pad core
	'#8f7e5f', // P: mid pad
	'#a89774', // r: soft pad rim / heel cushion
];

// Rose-taupe gumline (H21°) -> warm yellow-ivory directional saber fangs (H50° — 29° hue shift!)
export const FANG = [
	'#a3877b', // g: deep rosy gumline
	'#baa193', // G: soft gum transition
	'#d1cbb6', // v: back-shaded ivory
	'#e3dfc9', // V: mid warm ivory
	'#f1eee1', // F: front-lit sunlit ivory tip
];

// Charcoal nose leather & warm snout bridge
export const NOSE = [
	'#231f20', // n: deep nostril / nose bottom
	'#342f30', // N: dark charcoal leather
	'#494342', // k: mid taupe-charcoal bridge
	'#5f5754', // K: lit snout ridge
];

// Wet mouth interior (upper palate, tongue, teeth)
export const MOUTH = [
	'#73252c', // x: deep throat shadow
	'#943139', // t: dark palate / tongue shade
	'#b5434c', // T: mid wet red tongue
	'#cc5b62', // h: lit tongue center
	'#f2ede2', // w: crisp white tooth
];

// Binocular corner-wrapping eye
export const EYE = [
	'#faf6ee', // W: sharp white glint/sclera
	'#120f11', // E: deep black pupil
	'#dea434', // I: warm amber iris top
	'#b37d1f', // A: shaded amber iris bottom
];

export const LEGEND = {
	D: MARK[0], d: MARK[1], m: MARK[2], e: MARK[3],
	'0': GOLD[0], '1': GOLD[1], '2': GOLD[2], '3': GOLD[3], '4': GOLD[4],
	c: CREAM[0], C: CREAM[1], b: CREAM[2], B: CREAM[3], Q: CREAM[4],
	p: PAD[0], P: PAD[1], r: PAD[2],
	g: FANG[0], G: FANG[1], v: FANG[2], V: FANG[3], F: FANG[4],
	n: NOSE[0], N: NOSE[1], k: NOSE[2], K: NOSE[3],
	x: MOUTH[0], t: MOUTH[1], T: MOUTH[2], h: MOUTH[3], w: MOUTH[4],
	W: EYE[0], E: EYE[1], I: EYE[2], A: EYE[3],
};

export const MASTER_PALETTE = [
	...MARK, ...GOLD, ...CREAM, ...PAD, ...FANG, ...NOSE, ...MOUTH, ...EYE,
];
