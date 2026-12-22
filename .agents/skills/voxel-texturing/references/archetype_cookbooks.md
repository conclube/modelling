# Biological & Material Archetype Cookbooks

Multi-layer painterly recipes derived directly from F&A Revival corpus studies across all 5 creature/material archetypes.

---

## 1. Scaled Reptiles & Dinosaurs
*(Triceratops, Tyrannosaurus, Spinosaurus, Stegosaurus, Allosaurus, Ceratosaurus, Ankylosaurus)*

- **Palette Architecture:** 3–4 anchor warm/cool chromatic earth or slate swatches (`12–16` step OKLCH bridge) + **1 high-chroma display/horn accent** (crimson frill/sail, turquoise brow horn, ember plates, icy cyan dewlap). Harmonize with `#443d34` (`0.12–0.16`).
- **`L1_Base_Countershade`:** `drip_countershade` (`split: 0.54`, `softness: 0.70`, `drip_depth: 0.36`). Dark dorsal spine dripping downward into bright cream/rose/sand belly.
- **`L2_Tactile_Surface`:** `tactile_hide` on `facing:up`/`facing:down` (`strength: 0.85`) + gentle `tactile_hide` on flanks/limbs/rear frill (`strength: 0.38`). Smooth `longitudinal_gradient` on horns/spikes/claws (dark root → ivory tip).
- **`L3_Macro_Markings`:**
  - Quadrupeds (`triceratops`, `ankylosaurus`): `pebble_spots` with 1px AA halos across lower flanks, thighs, and ankles + curved `ase_paint_strokes` haunch muscle sweeps.
  - Bipedal theropods / tails (`tyrannosaurus`, `allosaurus`, `spinosaurus`, `stegosaurus`): `dorsal_chevrons` on tail/back + osteoderm/rib stud dots via `ase_paint_strokes` (`kind: "spot"`).
- **`L4_MultiCube_Display`:** Unified multi-cube crescents/flames across frills, sails, or plates using `ase_paint_strokes` + alpha `ase_paint_grid`; osteoderm bumps strictly on verified **outer** rims; dark calm hide on rear/inner faces.
- **`L5_Head_Anatomy`:** Compact **2×2** fierce eye + continuous orbital-to-nostril war-paint mask bridging `head` → `snout/beak`; dark keratin beak/lips; subtle gums/teeth on open jaws; dappled toes with soft clefts.
- **`L6–L7`:** `painterly_glaze` (`crevice_only: true`, `ao_strength: 0.24`, `shadow_tint: "#241e26"`) + restrained `manual_aa` (`threshold: 44`, `strength: 0.34`).

---

## 2. Shaggy & Spotted Mammals
*(Mammoth, Smilodon, Quagga, Elasmotherium, Megaloceros)*

- **Palette Architecture:** Classic **warm hue-shift arc** (e.g., espresso `#3d281a` → golden-tawny `#a87b48` → cream `#e8d39f`, ~30–35° OKLCH sweep!) + dusty rose/slate nose & pink-taupe inner ear/mouth accents.
- **`L1_Base_Countershade`:** `drip_countershade` (`drip_depth: 0.18–0.26`, softer horizontal transition than reptiles) with bright cream chest/belly/muzzle.
- **`L2_Tactile_Surface`:** `painterly_fur` across body, mane, neck, limbs, and tail (`axis: "y"` on vertical flanks/legs; `axis: "z"` along backs/tails). Enable **`fringe_bottom: true`** on overhanging belly skirts/mane flaps for authentic shaggy alpha-cutout silhouettes!
- **`L3_Macro_Markings`:**
  - Spotted cats (`smilodon`): `painterly_rosettes` (open dark espresso C/O-rings with warm amber interiors!) across back, flanks, thighs, fading out cleanly above the bright belly; banded/ringed tail tip via `dorsal_chevrons`.
  - Trunked/wrinkled mammals (`mammoth`): `skin_folds` along trunk & joints + `longitudinal_gradient` on sweeping curved ivory tusks (`#6c624e → #ede4c6`).
  - Striped equids (`quagga`): `dorsal_chevrons` / warped `stripes` fading smoothly down into warm cream hind legs.
- **`L5_Head_Anatomy`:** Feline tear-duct eyeliner + forehead stripes + pale whisker pads + dusty-rose nose + inner ear cavity (`darken:30` + soft rose tint) + crimson-pink tongue/mouth (`jaw:up`) + ivory saber fangs (`longitudinal_gradient`).
- **`L6–L7`:** `painterly_glaze` (`crevice_only: true`, `ao_strength: 0.26`, `shadow_tint: "#2b2024"`). Skip aggressive `manual_aa` on high-frequency fur strands so hair locks stay crisp.

---

## 3. Feathered Dinosaurs & Birds
*(Dodo, Therizinosaurus, Velociraptor, Kelenken, Gastornis, Confuciusornis)*

- **Palette Architecture:** Soft earthy browns/slates/creams paired with **striking avian display pops** (turquoise dodo beak/therizinosaurus throat, amber crest, iridescent wing tips).
- **`L1_Base_Countershade`:** Soft `drip_countershade` (`drip_depth: 0.20`, `softness: 0.78`) blending darker dorsal cape into warm sunlit chest blush.
- **`L2_Tactile_Surface`:** `layered_feathers` across torso, wings, neck, thighs, and tail fans (staggered V-chevron plumes with highlighted rims and 1px cast shadow underneath).
- **`L3_Macro_Markings`:** Crisp barred wing feathers (`ase_paint_grid` / `dorsal_chevrons`), golden/turquoise throat blush (`ase_paint_strokes` feathered `ellipse`), darker cap/crown on head.
- **`L5_Head_Anatomy`:** Crisp glossy dark eye with warm tiny highlight + subtle pale eye-ring; keratin hooked beak (`longitudinal_gradient` + dark tip + nostril slit); delicate scale scutes along lower bird shanks & splayed toes.
- **`L6–L7`:** `painterly_glaze` (`crevice_only: true`, `ao_strength: 0.22`) preserving layered plume edge crispness.

---

## 4. Aquatic Reptiles & Fish
*(Mosasaurus, Megalodon, Plesiosaurus, Liopleurodon, Coelacanth, Sturgeon)*

- **Palette Architecture:** Cool **chromatic slate/blue-grey** triad (`#262f35 → #47525a → #9099a1`, OKLCH `H ≈ 235–245°`) + stark pale-silver/cool-ivory belly + tiny piercing amber/gold eyes (`#d9b43a`). Harmonize with deep-ocean `#28404d` (`0.14`).
- **`L1_Base_Countershade`:** High-contrast `drip_countershade` (`split: 0.62`, `softness: 0.42`, `drip_depth: 0.24`) for crisp marine camouflage (dark top blends into deep water, bright silver belly blends into surface glare).
- **`L2_Tactile_Surface`:** Smooth `tactile_hide` (`scale: 1.15`, `strength: 0.75`) for wet mottled specular sheen along dorsal/belly surfaces.
- **`L3_Macro_Markings`:** `dorsal_chevrons` (`scale: 0.9–1.2`) across back and tail creating sweeping hydrodynamic V-bars + arching rib stripes wrapping down into the mottled silver belly.
- **`L5_Head_Anatomy`:** Fierce narrow amber slit eye recessed along brow; subtle tooth row along jaw seam; crimson inner mouth/gills where visible; dark-edged tapered flippers/fins (`longitudinal_gradient`).
- **`L6–L7`:** Cool `painterly_glaze` (`shadow_tint: "#1b2430"`, `ao_strength: 0.22`) + gentle `manual_aa` (`strength: 0.30`).

---

## 5. Arthropods & Hard Inorganic Materials (Armor, Stone, Metal, Wood)
*(Meganeura, Dicranurus, Arthropleura, Shields, Carved Structures)*

- **Arthropods / Chitin:** Bold high-contrast segmented carapace bands (`dorsal_chevrons` / crisp `ase_paint_grid`), warm gold/ochre + deep mahogany/indigo chitin sheen, crisp translucent wing veins (`alpha` grid over empty background for dragonfly/meganeura wings!).
- **Hard Inorganics (Stone, Metal, Carved Wood):** These are the **only** materials where `bevel_highlight: 0.16–0.30` and `edge_darken: 0.10–0.18` belong!
  - **Metal:** Cool indigo-steel shadows (`#2f3745`) → brushed silver mid (`metal_brushed`) → crisp warm specular edge glint (`#ece6d8`).
  - **Wood:** `wood_grain` aligned along plank/beam axis + warm umber knots.
  - **Stone:** `stone_cracks` + `tactile_hide` micro-pitting + cool/warm chromatic grey shift.
