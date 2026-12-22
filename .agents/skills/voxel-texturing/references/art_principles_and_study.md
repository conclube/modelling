# Art Principles, 14-Species Forensics, 4 Eye Archetypes & Material Budgets (V4)

Pixel-level forensics across **14 Fossils & Archeology Revival textures**, a **10-species head/eye audit**, and 1:1 zoomed comparisons explaining every visual gap between V0–V3 attempts and original F&A assets.

---

## 1. The 14-Species F&A Palette & Step Distribution

| Asset | `uniq` | `c50` | `c80` | `c95` | `zero%` | `tiny%` | `mid%` | `crisp%` | `bold%` | Feel |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **F&A `triceratops` (2×)** | **91** | **9** | **18** | **43** | **19.1** | **4.8** | **51.6** | 15.2 | 9.4 | Smooth 2× earthy hide + soft-AA rose frill |
| **F&A `smilodon` (1×)** | **41** | **6** | **11** | **17** | **31.7** | **0.0** | 27.5 | 11.7 | 29.1 | Crisp golden coat + spaced 3×3/4×4 icons |
| **F&A `tyrannosaurus`** | 63 | 5 | 12 | 26 | 21.1 | 0.7 | 61.7 | 5.4 | 11.1 | Bold dark hide + icy cyan dewlap |
| **F&A `spinosaurus`** | 81 | 6 | 14 | 41 | 22.8 | 23.6 | 33.5 | 5.7 | 14.3 | Dusty plum + glowing ember sail |
| **F&A `stegosaurus`** | 65 | 10 | 22 | 34 | 42.8 | 7.5 | 32.8 | 6.4 | 10.5 | Crisp moss clusters + framed plates |
| **F&A `allosaurus`** | 69 | 6 | 12 | 28 | 14.2 | 0.0 | 53.6 | 10.8 | 21.4 | Dotted arches + orange horns |
| **F&A `dilophosaurus`** | 47 | 7 | 14 | 25 | 15.2 | 10.0 | 48.0 | 9.8 | 17.0 | Dramatic flank saddles + fiery crests |
| **F&A `pachyrhinosaurus`** | 61 | 8 | 17 | 26 | 26.6 | 0.0 | 54.2 | 10.5 | 8.6 | Sculpted boss + dotted arch hips |
| **F&A `mosasaurus`** | 32 | 7 | 14 | 20 | 16.2 | 0.0 | 54.9 | 16.3 | 12.6 | Crisp aquatic chevrons |
| **F&A `mammoth`** | 28 | 4 | 7 | 9 | 31.6 | 0.0 | 62.7 | 5.2 | 0.5 | Ultra-tight woolly brown ramp |
| **F&A `ceratosaurus`** | 32 | 6 | 11 | 18 | 20.6 | 11.4 | 44.0 | 2.9 | 21.0 | Crisp bone skull + teal brow horns |

**Critical V4 Nuance:** Do NOT crush 2× HD hide down to 10 harsh bands (`midΔ=11%`). Original 2× Triceratops relies on **51.6% gentle mid-steps (`ΔRGB 8–27`)** for smooth dorsal-to-belly glide and soft-haloed oval dapples, while 1× Smilodon uses crisp bold steps (`29.1%`) with bright golden corridors.

---

## 2. The 4 Verified F&A 3D Eye Archetypes (10-Species Audit)

F&A never paints flat side stickers — eyes obey **3D cube corners, brow ridges, and occlusion**:

| Archetype | Verified Species | Exact Placement & 3D Corner Rule |
|---|---|---|
| **1. Binocular Corner-Wrap** | `Smilodon`, `Tyrannosaurus` | Eye physically wraps the shared vertical front corner between `head:north` and `head:east/west`! On `head1:north` (`7×7`), white glint `W` sits at `(0,1)`/`(6,1)` directly above black pupil `P` at `(0,2)`/`(6,2)` so the predator stares *forward*; on `head1:east` (`6×7`, `lx=5` front), `P` occupies `(5,1..2)` touching that exact corner with the 2px amber iris right behind it at `(4,1..2)`. |
| **2. 1× Lateral Brow-Slit** | `Allosaurus`, `Spinosaurus`, `Ceratosaurus` | Tight `2×1` or `3×1` slit directly tucked beneath a 1px dark brow ridge (`no` white sclera dot) — menacing predatory squint integrated cleanly into the skull plane. |
| **3. 1× Compact `2×2` Corner Block** | `Stegosaurus`, `Velociraptor`, `Pachyrhinosaurus`, `Brachiosaurus` | Crisp `2×2` square (`1px` white upper-front glint + L-shaped black pupil + muted eyelid/socket edge) positioned cleanly above a lighter jaw/cheek band. |
| **4. 2× HD `3×2` Orbital Socket** | `Triceratops` | Horizontal `3×2` eye (`[W][P][I] / [P][P][D]`) nestled inside a softly shaded desaturated rose-crimson socket on `head:east` (`6×8`), while occluded `head:north` stays clean dark brow + soft taupe chin (no phantom bright red square behind the beak!). |

Always inspect `ase_inspect_3d_net` before placing eye pixels so you match exact border columns (`north:left ↔ east:right` vs `north:right ↔ west:left`).

---

## 3. Material-Specific Shading Budgets (Zero Cross-Contamination)

| Material Class | Noise Budget | Palette / Step Rule | Key Craft Detail |
|---|---|---|---|
| **Matte Keratin** (horns, beak, claws) | **0%** | 2–4 close matte tones (`longitudinal_gradient` with `noise: 0`) | Smooth dusty-taupe horns & dark slate beaks; zero camo blotches or random grey squares. |
| **Paws / Feet / Toes** | Minimal | Whisper-subtle 1-step creases (`ΔL ~ 3–5%`) | No punched black toe holes; brighten undersides to offset Minecraft's `0.5×` bottom shading. |
| **2× HD Reptile Hide** | Smooth organic | 6–9 close steps (`midΔ ≈ 40–55%`) | Soft-haloed `2×2`/`3×2` oval dapples (`core` + 1px midtone halo); calm dorsal back (darker spine midline softening outward, **zero `((lx+ly)&1)` parity!**). |
| **1× Crisp Fur & Markings** | Clean icon spacing | 3-ramp economy + shade-aware lighter steps near belly | Single-pass hand-spaced `3×3`/`4×4` open rosettes separated by 1–2px golden corridors; horizontal ruff bars (`poofsR:north`); broad symmetrical rounded cream chest bib. |
| **Fangs / Nose / Wet Mouth / Inner Ear** | Sculpted anatomical | Dedicated micro-ramps per organ | Pinkish-taupe gumline -> front-lit/back-shaded ivory fangs; charcoal nose leather (no random pink dot); wet fleshy-red tongue + crisp `1×1` white lower teeth on `jaw:up`; bright sunlit cream inner ear. |
| **Display Tissue** (frills, crests, sails) | Smooth AA | Desaturated analogous hues softly anti-aliased into dark bone | No neon orange/yellow blowouts; muted bone osteoderms strictly on outer rims. |

---

## 4. Minecraft Directional Lighting Compensation (Measured)

Minecraft applies fixed per-face brightness multipliers (top `1.0×`, sides `0.6–0.8×`, bottom `0.5×`). Original F&A artists compensate directly inside the texture:

| Asset | `up` avgL | `up` mid−edge L | `down` avgL | `north` avgL | `south` avgL | `east/west` avgL |
|---|---:|---:|---:|---:|---:|---:|
| **`TRI ORIG`** | `0.236` | **`-0.027`** | `0.591` | `0.340` | `0.356` | `0.375` |
| **`SMI ORIG`** | `0.496` | `-0.015` | `0.786` | `0.572` | `0.577` | `0.563` |

Notice **BOTH** species darken the dorsal spine midline relative to the outer edges (`midMinusEdgeL < 0`) and paint undersides ~`1.6×–2.5×` brighter than dorsal backs so Minecraft's `0.5×` bottom shading still reads naturally!

---

## 5. Same-Material 3D Seam Baseline

Audit **same-material** seams (`seam_3d_audit.same_material_mean_delta`) separately from intentional material boundaries (`beak ↔ horn`, `nose ↔ muzzle`, `leg-bar ↔ cream paw`). Joined torso/limb pairs should glide cleanly (`lowerBody ↔ upperBody`, `chest ↔ basin`, `thigh ↔ leg`, `upperarm ↔ lowerarm`).

---

## 6. V6 Brushwork & Anti-Autoregressive-Row-Trap Forensics

Side-by-side macro inspections (`560×480`) and per-face homogeneity measurements between F&A Originals and V5/V6 exposed why naive row-by-row ASCII typing failed:

| Face | F&A Orig `top1%` | V5 `top1%` | F&A Orig `hSame%` | V5 `hSame%` | Artistic Lesson |
|---|---:|---:|---:|---:|---|
| `tri lowerBodyBreathing:east` | `10.2%` | `21.1%` | **`15.8%`** | **`45.4%`** | Drip vertical-diagonal skin folds from spine; seat osteoderm pits inside folds; ground lower flank in warm taupe (save pale cream for `:down`). |
| `tri leftThigh:west` | `22.5%` | `15.8%` | **`10.2%`** | **`75.9%`** | `:west` is OUTER (`occ=6.7%`, `lx=0=south`); sculpt a sweeping diagonal dark haunch mass wrapping onto `:north` against warm sunlit rear muscle. |
| `tri leftLeg:east/west` | `15.0%` | `25.0%` | **`5.6%`** | **`61.1%`** | Dappled organic taupe wrap — never horizontal ruler stripes and never a lone giant dark square in the middle of a smooth shin. |
| `smi upperarmR:east` | **`20.5%`** | **`60.3%`** | `20.0%` | `53.8%` | Never paint a flat `'2'` coat wall under markings! Shade russet→tawny→gold→honey→cream continuously beneath connected open `C`/`J`/`L` rosettes. |
| `smi chest:up` / `basin:up` | **`26.5%`** | **`68.9%`** | `34.2%` | `58.3%` | Warm cinnamon-russet spine + asymmetric connected rosettes with 2–3px breathing fur pockets (no 1px diagonal checkerboard!). |
| `smi lowerarmR:east` / `poofsR:north` | `24.0% / 20.0%` | `28.0% / 37.1%` | `40.0% / 21.4%` | **`70.0% / 71.4%`** | Alternate luminous cream/honey fur with crisply notched 2-tone dark tiger bars; erase unused floating `mane`/`lowermane` cards. |

**Honesty Detectors Added to `ase_verify_uv` (V6):**
- `FLAT_BACKGROUND_WALL` (`dominant_color_faces`): visible faces (`>= 24px`, `occ < 75%`, excluding `down` and tiny/interior/cutout parts) where 1 flat color exceeds `48%` (`58%` on calm `up` / `frill*:south` faces).
- `UNIFORM_ROW_BANDING` (`horizontal_stripe_faces`): side faces (`rw >= 5, rh >= 4`) where `hSame > 42%` (`52%` on narrow banded/bib faces `rw <= 5` or `chest:north`) and `hSame > vSame * 1.35`.
- Verified **0 false positives** against both F&A Originals (`triceratops_male.png`, `smilodon_male.png`).
