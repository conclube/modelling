// Hue-shifted 54-color artist palette for V6 Triceratops (2x HD tactile pachyderm hide + warm-to-cool material shifts)

export const HIDE = [
	'#271f1a', // 0: deepest espresso crevice / fold trough (H23)
	'#302620', // 1: dark dorsal umber (H23)
	'#3a2f28', // 2: deep warm brown (H24)
	'#463930', // 3: mid-dark hide (H25)
	'#53453a', // 4: warm umber transition (H26)
	'#615246', // 5: earthy midtone (H27)
	'#716154', // 6: soft flank midtone (H27)
	'#827265', // 7: taupe transition (H27)
	'#948477', // 8: warm taupe lower flank (H26)
	'#a7978a', // 9: light dusty bone (H26)
	'#b9a99d', // A: belly edge (H26)
	'#cdc0b5', // B: bright belly mid (H27)
	'#dbd0c7', // C: sunlit bone-cream belly center (H27)
];

// Two warm-tinted leather fold tones to give vertical skin folds subtle warm-vs-cool dimensionality
export const HIDE_WARM = [
	'#4e3f33', // z: warm dusty-umber crease/ridge shadow
	'#7b6959', // Z: warm sandstone-taupe sunlit fold ridge
];

// Horn: dark warm-umber root sheath (H24) -> cool dusty rose-mauve keratin (H6..10) (~18° hue shift!)
export const HORN = [
	'#2b221c', // h: root sheath dark (H24)
	'#483c39', // j: root collar transition (H12)
	'#5c4e4b', // q: deep mauve keratin (H10)
	'#6c5d5b', // Q: mid-dark mauve keratin (H7)
	'#7b6a68', // u: mid keratin (H6)
	'#887674', // U: lit keratin ridge (H6)
	'#968482', // Y: pale horn tip / top highlight (H6)
];

// Beak: dark charcoal slate with subtle 13° warm-brown shift (H17 -> H30)
export const BEAK = [
	'#191412', // b: deep beak edge / nostril (H17)
	'#211c19', // k: dark charcoal slate (H22)
	'#28221e', // K: mid slate (H25)
	'#302a25', // n: soft lit slate (H27)
	'#3a342e', // N: warm grey-brown highlight bevel (H30)
];

// Frill & orbital display tissue: desaturated analogous rose-crimson (H14 -> H5)
export const ROSE = [
	'#422923', // r: deepest umber-rose bleed (H14)
	'#542d27', // R: dark muted crimson (H8)
	'#69312b', // f: mid-dark rose (H6)
	'#803731', // F: mid rose-crimson (H5)
	'#96413a', // a: lit rose lobe (H5)
	'#ab4e46', // s: warm crimson highlight (H5)
	'#bc5d54', // S: softest display peak (H5)
];

// Osteoderm bone bumps (desaturated warm grey, H24)
export const OSTEO = [
	'#4a413b', // o: dark bone base
	'#5e544d', // O: mid bone bump
	'#746961', // g: lit bone bump
	'#8b8077', // G: outer rim highlight
];

// Wet mouth interior (palate/tongue + white cheek teeth)
export const MOUTH = [
	'#5e1f22', // v: deep throat shadow
	'#7d292d', // V: dark palate/tongue
	'#993539', // t: mid wet red tissue
	'#b2474b', // T: lit tongue / palate center
	'#dfd7cc', // w: shaded tooth edge
	'#f4efe6', // W: clean ivory tooth crown
];

// Natural 2x HD olive-chartreuse eye
export const EYE = [
	'#f3eee4', // e: warm sclera glint
	'#100d0e', // P: deep pupil
	'#9eb144', // I: olive-chartreuse iris
	'#75872f', // D: shaded iris edge
];

export const LEGEND = {
	'0': HIDE[0], '1': HIDE[1], '2': HIDE[2], '3': HIDE[3], '4': HIDE[4],
	'5': HIDE[5], '6': HIDE[6], '7': HIDE[7], '8': HIDE[8], '9': HIDE[9],
	A: HIDE[10], B: HIDE[11], C: HIDE[12],
	z: HIDE_WARM[0], Z: HIDE_WARM[1],
	h: HORN[0], j: HORN[1], q: HORN[2], Q: HORN[3], u: HORN[4], U: HORN[5], Y: HORN[6],
	b: BEAK[0], k: BEAK[1], K: BEAK[2], n: BEAK[3], N: BEAK[4],
	r: ROSE[0], R: ROSE[1], f: ROSE[2], F: ROSE[3], a: ROSE[4], s: ROSE[5], S: ROSE[6],
	o: OSTEO[0], O: OSTEO[1], g: OSTEO[2], G: OSTEO[3],
	v: MOUTH[0], V: MOUTH[1], t: MOUTH[2], T: MOUTH[3], w: MOUTH[4], W: MOUTH[5],
	e: EYE[0], P: EYE[1], I: EYE[2], D: EYE[3],
};

export const MASTER_PALETTE = [
	...HIDE, ...HIDE_WARM, ...HORN, ...BEAK, ...ROSE, ...OSTEO, ...MOUTH, ...EYE,
];
