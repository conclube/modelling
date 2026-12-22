// Hue-shifted 38-color artist palette for V6 Smilodon (1x crisp plush feline coat: 7-step cinnamon-russet -> tawny -> honey -> cream!)

// Espresso markings (H30..33° — harmonized warm plush dark brown so contrast reads organic, never harsh static!)
export const MARK = [
	'#4e3822', // D: deepest dorsal espresso
	'#61462b', // d: dark flank marking
	'#725434', // m: mid warm marking (belly-adjacent)
	'#84633e', // e: softest belly-edge marking
];

// Lush hue-shifted 7-step golden coat (H26° cinnamon-russet -> H41° soft honey-cream!)
export const GOLD = [
	'#865632', // R: warm cinnamon-russet dorsal spine & shoulder
	'#96663c', // 0: warm chestnut-gold
	'#a57847', // 1: rich savanna tawny
	'#b38b54', // 2: mid savanna gold
	'#c19d63', // 3: sunlit honey-gold
	'#ceb076', // 4: warm gold-to-cream bridge
	'#dbc389', // 5: soft sunlit honey-cream
];

// Saturated warm sunlit cream (H43° -> H46°, rising warmth!)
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
	R: GOLD[0], '0': GOLD[1], '1': GOLD[2], '2': GOLD[3], '3': GOLD[4], '4': GOLD[5], '5': GOLD[6],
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
