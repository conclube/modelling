# Style Modes, V4 Telemetry Gates & Proportional Craft Recipes

V4 replaces procedural noise recipes with **3D-net inspection (`ase_inspect_3d_net`)**, **exact-dimension multi-face pixel-craft (`ase_paint_net`)**, and **tight 6-view 3D close-up verification (`bb_viewport_closeup_sheet`)**.

---

## 1. `ase_verify_uv` `style_mode` Telemetry Gates

| `style_mode` | Used For | `uniq` Cap | `c80` Cap | `tinyΔ%` Cap | `zeroΔ%` Floor | `midΔ%` Ideal | AO Mode |
|---|---|---:|---:|---:|---:|---:|---|
| **`crisp_1x`** | 1× mammals, aquatics, crisp vanilla-style creatures | `≤ 140` (ideal 24–55) | `≤ 32` (ideal 8–18) | `≤ 14%` (ideal 0–3%) | `≥ 12%` (ideal 18–38%) | `22–45%` | `palette_step_ao` |
| **`hd_painterly_2x`** | 2× HD F&A dinosaurs, reptiles with soft-blended hide | `≤ 240` (ideal 40–95) | `≤ 55` (ideal 12–28) | `≤ 18%` (ideal 2–8%) | `≥ 12%` (ideal 15–35%) | **`35–58%`** | `palette_step_ao` (gentle `0.14–0.18`) |

- `LOW_DETAIL_FOCAL` automatically excludes matte keratin (`horn`, `foot`, `hand`, `claw`, `teeth`), `up`/`down` faces, `beak:north/south`, non-front `frill` faces, and any face with `>= 45%` 3D occlusion.
- Always judge seam smoothness by **`seam_3d_audit.same_material_mean_delta`**, not raw cross-material boundaries.

---

## 2. V4 Tool Pairing Table

| Task | V4 Tool | Rule |
|---|---|---|
| Check shared 3D borders & buried pixels | `ase_inspect_3d_net({ cubes, zoom: 12 })` | Run **before** painting any head, eye, jaw, frill, or limb. |
| Paint multi-face hero art & body flanks | `ase_paint_net({ strict_size: true, faces })` | Atomic batched write; throws immediately if a row/col count is wrong. |
| Smooth torso/limb base volume | `ase_pattern({ pattern: "world_countershade" })` | Starting foundation only (`softness: 0.65–0.75`); refine hero sides by hand. |
| Calm dorsal back (`up`) / belly (`down`) | `ase_pattern({ pattern: "crisp_scale_weave" })` | Parity-free V4 version: darker spine midline softening outward. |
| Matte horns, beaks, claws | `ase_pattern({ pattern: "longitudinal_gradient", noise: 0 })` | **0% noise** clean directional keratin sweep. |
| Subtle crevice grounding | `ase_bake_3d_shading({ mode: "palette_step_ao", crevice_only: true })` | Exclude head, beak, nose, jaw, frills, horns, paws, teeth, cutout manes. |
| Close-up 3D visual review | `bb_viewport_closeup_sheet` | Mandatory 3×2 anatomical check (Head 3/4, Face Front, Side, Seam, Feet, Back). |

---

## 3. Canonical Hand-Crafted Pixel Templates (`ase_paint_net`)

Verify exact face orientation via `ase_inspect_3d_net` first!

### A. Binocular Corner-Wrap Eye (`Smilodon` / `T. rex`, `head1:north` 7×7 + `head1:east` 6×7)
- **`head1:north`** (white glint `W` at `(0,1)/(6,1)` above pupil `P` at `(0,2)/(6,2)`):
  ```text
  row 0: mGGDGGm   (brow crown)
  row 1: WGmGmGW   (corner sclera/glint!)
  row 2: PGGGGG P  (corner forward pupil!)
  ```
- **`head1:east`** (`lx=5` is front touching `head1:north`'s corner):
  `P` at `(5,1..2)`, amber iris `I`/`D` right behind at `(4,1..2)`, horizontal cheek/temple stripes below.

### B. 2× HD `3×2` Orbital Eye (`Triceratops`, `head:east` 6×8, `lx=0` front)
```text
row 1: rRRrH2   (desaturated rose socket)
row 2: RWPIrH   (W=glint, P=pupil, I=olive iris)
row 3: RPPErH   (P=pupil, E=darker olive)
row 4: rRrrHH   (softly shaded lower socket)
```

### C. Whisper-Subtle 3-Toe Foot (`leftFoot:north` 6×4, `footR:north` 5×3)
- Reptile (`6×4`): bright warm taupe (`H7`) with 1-step (`H6`/`H5`) subtle toe crease columns — zero black slots.
- Mammal (`5×3`): sunlit cream (`C2`/`C3`) with 1-step warm-tan (`C0`) toe divider pixels at bottom row only.

### D. Wet Mouth Interior (`jaw1:up` 4×6)
```text
rows: ["TWTT", "TTTT", "tttt", "WttW", "tTTt", "TWW T"]  // red fleshy tongue + crisp 1x1 white lower teeth along edges!
```
*(Exact dimensions vary per model — always confirm with `ase_inspect_3d_net`.)*
