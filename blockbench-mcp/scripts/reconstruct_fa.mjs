import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BlockbenchClient, WORKSPACE_ROOT } from '../server/blockbench_process.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FA_ROOT = path.join(WORKSPACE_ROOT, 'FossilsArcheologyRevival-decompiled');
const ASSETS_OUT = path.join(WORKSPACE_ROOT, 'FossilsArcheologyRevival-assets');
const VERIFY_DIR = path.resolve(
	process.env.BB_VERIFY_DIR ||
		'C:\\Users\\lorentz\\.gemini\\antigravity\\brain\\ef516911-5404-4e0d-8b8a-0fa09efb138b\\scratch\\verification'
);

const TRILOBITES = new Set(['dicranurus', 'lonchodomas', 'scotoharpes', 'walliserops']);
const KEY_ANIM_STRIP_ENTITIES = new Set([
	'tyrannosaurus',
	'stegosaurus',
	'pteranodon',
	'mosasaurus',
	'edaphosaurus',
	'brachiosaurus',
	'triceratops',
	'ceratosaurus',
	'velociraptor',
	'spinosaurus',
	'dicranurus',
	'meganeura',
	'failuresaurus_theropod',
	'alligator_gar',
	'dodo',
	'mammoth',
]);
const KEY_UV_OVERLAY_ENTITIES = new Set([
	'tyrannosaurus',
	'edaphosaurus',
	'brachiosaurus',
	'triceratops',
	'quagga',
	'dicranurus',
	'ceratosaurus',
]);

const QUAGGA_HORSE_GEO = {
	format_version: '1.12.0',
	'minecraft:geometry': [
		{
			description: {
				identifier: 'geometry.quagga',
				texture_width: 64,
				texture_height: 64,
				visible_bounds_width: 3,
				visible_bounds_height: 3,
				visible_bounds_offset: [0, 1.25, 0],
			},
			bones: [
				{
					name: 'body',
					pivot: [0, 13, 5],
					cubes: [
						{ origin: [-5, 11, -12], size: [10, 10, 22], uv: [0, 32] },
					],
				},
				{
					name: 'saddle',
					parent: 'body',
					pivot: [0, 13, 5],
					cubes: [
						{ origin: [-5, 12, -4], size: [10, 9, 9], inflate: 0.5, uv: [26, 0] },
					],
				},
				{
					name: 'left_chest',
					parent: 'body',
					pivot: [6, 21, 5],
					rotation: [0, 90, 0],
					cubes: [
						{ origin: [2, 13, 3], size: [8, 8, 3], uv: [26, 21] },
					],
				},
				{
					name: 'right_chest',
					parent: 'body',
					pivot: [-6, 21, 5],
					rotation: [0, -90, 0],
					cubes: [
						{ origin: [-10, 13, 3], size: [8, 8, 3], uv: [26, 21] },
					],
				},
				{
					name: 'tail',
					parent: 'body',
					pivot: [0, 20, 8],
					rotation: [30, 0, 0],
					cubes: [
						{ origin: [-1.5, 6, 8], size: [3, 14, 4], uv: [42, 36] },
					],
				},
				{
					name: 'head_parts',
					pivot: [0, 17, -8],
					rotation: [30, 0, 0],
					cubes: [
						{ origin: [-2, 14, -11.5], size: [4, 12, 7], uv: [0, 35] },
						{ origin: [-1, 14, -4.5], size: [2, 16, 2], uv: [56, 36] },
					],
				},
				{
					name: 'head',
					parent: 'head_parts',
					pivot: [0, 25, -8],
					cubes: [
						{ origin: [-3, 25, -13], size: [6, 5, 7], uv: [0, 13] },
						{ origin: [-2, 25, -18], size: [4, 5, 5], uv: [0, 25] },
					],
				},
				{
					name: 'left_ear',
					parent: 'head',
					pivot: [1.55, 30, -6.5],
					cubes: [
						{ origin: [0.55, 30, -7], size: [2, 3, 1], inflate: -0.001, uv: [19, 16] },
					],
				},
				{
					name: 'right_ear',
					parent: 'head',
					pivot: [-1.55, 30, -6.5],
					cubes: [
						{ origin: [-2.55, 30, -7], size: [2, 3, 1], inflate: -0.001, uv: [19, 16] },
					],
				},
				{
					name: 'left_hind_leg',
					pivot: [3, 10, 7],
					cubes: [
						{ origin: [1, 0, 5], size: [4, 11, 4], uv: [48, 21] },
					],
				},
				{
					name: 'right_hind_leg',
					pivot: [-3, 10, 7],
					cubes: [
						{ origin: [-5, 0, 5], size: [4, 11, 4], uv: [48, 21] },
					],
				},
				{
					name: 'left_front_leg',
					pivot: [3, 10, -10],
					cubes: [
						{ origin: [1, 0, -12], size: [4, 11, 4], uv: [48, 21] },
					],
				},
				{
					name: 'right_front_leg',
					pivot: [-3, 10, -10],
					cubes: [
						{ origin: [-5, 0, -12], size: [4, 11, 4], uv: [48, 21] },
					],
				},
			],
		},
	],
};

function parseArgs(argv) {
	const opts = { only: null, skipVisual: false, swiftShader: false, allStrips: false };
	for (const a of argv) {
		if (a.startsWith('--only=')) {
			opts.only = new Set(a.slice('--only='.length).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
		} else if (a === '--skip-visual') {
			opts.skipVisual = true;
		} else if (a === '--swiftshader') {
			opts.swiftShader = true;
		} else if (a === '--all-strips') {
			opts.allStrips = true;
		}
	}
	return opts;
}

function buildEntityCatalog() {
	const infoJavaPath = path.join(
		FA_ROOT,
		'com/github/teamfossilsarcheology/fossil/entity/prehistoric/base/PrehistoricEntityInfo.java'
	);
	const infoText = fs.readFileSync(infoJavaPath, 'utf-8');
	const regex = /^\s+([A-Z0-9_]+)\(ModEntities\.[A-Z0-9_]+,\s*PrehistoricMobType\.([A-Z_]+),\s*TimePeriod\.([A-Z_]+)/gm;
	const catalog = [];
	let match;
	while ((match = regex.exec(infoText)) !== null) {
		const name = match[1].toLowerCase();
		const mobType = match[2].toLowerCase();
		const timePeriod = match[3].toLowerCase();
		const isTrilobite = TRILOBITES.has(name);
		const geoName = isTrilobite ? 'trilobite' : name;
		const geoPath = path.join(FA_ROOT, 'assets/fossil/geo/entity', `${geoName}.geo.json`);
		const animPath = path.join(FA_ROOT, 'assets/fossil/animations/entity', `${geoName}.animation.json`);
		const dataAnimPath = path.join(FA_ROOT, 'data/fossil/animations/entity', `${geoName}.animation.json`);
		const texDir = path.join(FA_ROOT, 'assets/fossil/textures/entity', name);
		const texFiles = fs.existsSync(texDir)
			? fs
					.readdirSync(texDir)
					.filter((f) => f.toLowerCase().endsWith('.png'))
					.map((f) => path.join(texDir, f))
			: [];

		catalog.push({
			name,
			category: mobType,
			timePeriod,
			geoName,
			geoPath,
			animPath: fs.existsSync(animPath) ? animPath : null,
			dataAnimPath: fs.existsSync(dataAnimPath) ? dataAnimPath : null,
			texFiles: sortTextures(name, texFiles),
		});
	}

	// Add the 5 failuresaurus variants under monster/
	const failDir = path.join(FA_ROOT, 'assets/fossil/textures/entity/failuresaurus');
	const failVariants = [
		'failuresaurus_dodo',
		'failuresaurus_fish',
		'failuresaurus_flying',
		'failuresaurus_sauropod',
		'failuresaurus_theropod',
	];
	for (const name of failVariants) {
		const geoPath = path.join(FA_ROOT, 'assets/fossil/geo/entity', `${name}.geo.json`);
		const animPath = path.join(FA_ROOT, 'assets/fossil/animations/entity', `${name}.animation.json`);
		const texPath = path.join(failDir, `${name}.png`);
		catalog.push({
			name,
			category: 'monster',
			timePeriod: 'special',
			geoName: name,
			geoPath,
			animPath: fs.existsSync(animPath) ? animPath : null,
			dataAnimPath: null,
			texFiles: fs.existsSync(texPath) ? [texPath] : [],
		});
	}

	return catalog;
}

function texturePriority(entityName, filePath) {
	const base = path.basename(filePath).toLowerCase();
	if (base === `${entityName}_male.png`) return [0, 0, base];
	if (base === `${entityName}.png`) return [0, 1, base];
	if (base === 'texturemap.png') return [0, 2, base];
	if (base === 'quagga_saddled.png') return [0, 3, base];
	if (base.startsWith('failuresaurus_') && !base.includes('sleeping') && !base.includes('skeleton')) return [0, 4, base];
	if (base === `${entityName}_female.png`) return [1, 0, base];
	if (base === `${entityName}_teen.png`) return [2, 0, base];
	if (base === `${entityName}_baby.png`) return [2, 1, base];
	if (!base.includes('sleeping') && !base.includes('skeleton')) return [3, 0, base];
	if (base.includes('sleeping')) {
		if (base === `${entityName}_male_sleeping.png`) return [4, 0, base];
		if (base === `${entityName}_female_sleeping.png`) return [4, 1, base];
		if (base === `${entityName}_teen_sleeping.png`) return [4, 2, base];
		if (base === `${entityName}_baby_sleeping.png`) return [4, 3, base];
		return [4, 4, base];
	}
	if (base.includes('skeleton')) return [5, 0, base];
	return [6, 0, base];
}

function sortTextures(entityName, files) {
	return [...files].sort((a, b) => {
		const pa = texturePriority(entityName, a);
		const pb = texturePriority(entityName, b);
		if (pa[0] !== pb[0]) return pa[0] - pb[0];
		if (pa[1] !== pb[1]) return pa[1] - pb[1];
		return pa[2].localeCompare(pb[2]);
	});
}

function countSourceAnimClips(animPath) {
	if (!animPath || !fs.existsSync(animPath)) return 0;
	const j = JSON.parse(fs.readFileSync(animPath, 'utf-8'));
	return Object.keys(j.animations || {}).length;
}

async function main() {
	const opts = parseArgs(process.argv.slice(2));
	let catalog = buildEntityCatalog();
	console.log(`Catalog built: ${catalog.length} total entities.`);
	if (opts.only) {
		catalog = catalog.filter((e) => opts.only.has(e.name));
		console.log(`Filtered by --only: ${catalog.length} entities.`);
	}
	fs.mkdirSync(ASSETS_OUT, { recursive: true });
	fs.mkdirSync(VERIFY_DIR, { recursive: true });

	const client = new BlockbenchClient({ headless: true, useSwiftShader: opts.swiftShader });
	const results = [];
	let hardFailures = 0;

	try {
		await client.ensureReady();
		const health = await client.health();
		console.log('Custom Blockbench ready:', health);

		for (let i = 0; i < catalog.length; i++) {
			const ent = catalog[i];
			const outDir = path.join(ASSETS_OUT, ent.category);
			const outPath = path.join(outDir, `${ent.name}.bbmodel`);
			fs.mkdirSync(outDir, { recursive: true });

			const expectedAnimCount = countSourceAnimClips(ent.animPath);
			const entry = {
				name: ent.name,
				category: ent.category,
				time_period: ent.timePeriod,
				geo_source: path.relative(WORKSPACE_ROOT, ent.geoPath).replace(/\\/g, '/'),
				anim_source: ent.animPath ? path.relative(WORKSPACE_ROOT, ent.animPath).replace(/\\/g, '/') : null,
				bbmodel_path: path.relative(WORKSPACE_ROOT, outPath).replace(/\\/g, '/'),
				expected_textures: ent.texFiles.length,
				expected_animations: expectedAnimCount,
				status: 'pending',
			};

			const t0 = Date.now();
			try {
				// Clean slate
				await client.rpc('project.create', {
					format: 'bedrock',
					name: ent.name,
					model_identifier: ent.name,
				});

				// Import Bedrock geo (Quagga uses authentic AbstractHorseModel + QuaggaModel.java 64x64)
				if (ent.name === 'quagga') {
					await client.rpc('project.import_bedrock_geo', {
						json: QUAGGA_HORSE_GEO,
					});
					entry.geo_source = 'QuaggaModel.java (AbstractHorseModel 64x64 inline reconstruction; jar quagga.geo.json is unused stray raptor mesh)';
				} else {
					await client.rpc('project.import_bedrock_geo', {
						path: ent.geoPath,
					});
				}

				// Load ALL textures with keep_size: true; select index 0 as default
				for (let ti = 0; ti < ent.texFiles.length; ti++) {
					const tp = ent.texFiles[ti];
					const base = path.basename(tp);
					await client.rpc('texture.load_file', {
						path: tp,
						name: base,
						keep_size: true,
						render_mode: 'default',
						select: ti === 0,
						apply_to_all: ti === 0,
					});
				}

				// Import Bedrock animations
				if (ent.animPath) {
					await client.rpc('project.import_bedrock_animations', {
						path: ent.animPath,
					});
				}

				// Import server-side action_delay markers as TimelineMarkers
				let markersAdded = 0;
				if (ent.dataAnimPath && fs.existsSync(ent.dataAnimPath)) {
					const dJson = JSON.parse(fs.readFileSync(ent.dataAnimPath, 'utf-8'));
					for (const [animName, animObj] of Object.entries(dJson.animations || {})) {
						const delays = animObj?.action_delay;
						if (Array.isArray(delays)) {
							for (const dt of delays) {
								if (typeof dt === 'number' && Number.isFinite(dt)) {
									await client.rpc('animation.add_marker', {
										animation: animName,
										time: dt,
										name: 'action_delay',
										color: 0,
									}).catch(() => {});
									markersAdded++;
								}
							}
						}
					}
				}

				// Save native Bedrock .bbmodel with all embedded textures
				const saved = await client.rpc('project.save_bbmodel', {
					path: outPath,
					name: ent.name,
					embed_textures: true,
				});
				await client.rpc('project.close', {});

				// Round-trip reload + full verification
				const reopened = await client.rpc('project.open_bbmodel', { path: outPath });
				if (reopened.meta?.model_format !== 'bedrock') {
					throw new Error(`Invalid meta.model_format: ${reopened.meta?.model_format}`);
				}
				if (reopened.meta?.format_version !== '5.0') {
					throw new Error(`Invalid meta.format_version: ${reopened.meta?.format_version}`);
				}
				if (reopened.counts.textures !== ent.texFiles.length) {
					throw new Error(`Texture count mismatch: got ${reopened.counts.textures}, expected ${ent.texFiles.length}`);
				}
				if (reopened.counts.animations !== expectedAnimCount) {
					throw new Error(`Animation count mismatch: got ${reopened.counts.animations}, expected ${expectedAnimCount}`);
				}

				const report = await client.rpc(
					'verify.full_report',
					ent.name === 'quagga' ? {} : { reference_geo_path: ent.geoPath },
					120000
				);

				let turnaroundPath = null;
				let animStripPath = null;
				let uvOverlayPath = null;

				if (!opts.skipVisual) {
					turnaroundPath = path.join(VERIFY_DIR, `${ent.category}_${ent.name}_turnaround.png`);
					await client.rpc('viewport.render_turnaround', {
						views: 4,
						cell_width: 440,
						cell_height: 330,
						padding: 1.05,
						save_path: turnaroundPath,
					});

					const needAnimStrip =
						expectedAnimCount > 0 &&
						(opts.allStrips || KEY_ANIM_STRIP_ENTITIES.has(ent.name) || report.animations.status !== 'pass');
					if (needAnimStrip) {
						const anims = await client.rpc('animation.list', {});
						const chosen =
							anims.find((a) => /walk|run|swim|fly|attack|idle/i.test(a.name)) || anims[0];
						if (chosen) {
							animStripPath = path.join(VERIFY_DIR, `${ent.category}_${ent.name}_anim.png`);
							await client.rpc('viewport.render_animation_strip', {
								animation: chosen.name,
								frames: 5,
								cell_width: 300,
								cell_height: 260,
								save_path: animStripPath,
							});
						}
					}

					const needUvOverlay =
						KEY_UV_OVERLAY_ENTITIES.has(ent.name) || report.textures_uvs.out_of_bounds_faces > 0;
					if (needUvOverlay) {
						uvOverlayPath = path.join(VERIFY_DIR, `${ent.category}_${ent.name}_uv.png`);
						await client.rpc('texture.render_uv_overlay', {
							size: 768,
							save_path: uvOverlayPath,
						});
					}
				}

				await client.rpc('project.close', {});

				entry.status = report.status;
				entry.bytes = saved.bytes;
				entry.format = reopened.meta.model_format;
				entry.format_version = reopened.meta.format_version;
				entry.box_uv = reopened.box_uv;
				entry.uv_size = [reopened.texture_width, reopened.texture_height];
				entry.counts = reopened.counts;
				entry.markers_added = markersAdded;
				entry.default_texture = report.textures_uvs.default_texture;
				entry.verify = {
					validator: report.validator.status,
					geometry: report.geometry.status,
					textures_uvs: report.textures_uvs.status,
					animations: report.animations.status,
					visual: report.visual.status,
					coverage_pct: report.visual.coverage_pct,
					anim_motion_delta_pct: report.visual.anim_motion_delta_pct,
					missing_texture_pixels: report.visual.missing_texture_pixels,
					oob_faces: report.textures_uvs.out_of_bounds_faces,
					upstream_orphans: report.animations.upstream_orphan_count,
					ref_diff_count: report.geometry.reference_diff?.diff_count ?? null,
					warnings: [
						...report.validator.warnings,
						...report.geometry.warnings,
						...report.textures_uvs.warnings,
						...report.animations.warnings,
						...report.visual.warnings,
					],
					errors: [
						...report.validator.errors,
						...report.geometry.errors,
						...report.textures_uvs.errors,
						...report.animations.errors,
						...report.visual.errors,
					],
				};
				entry.turnaround_png = turnaroundPath;
				entry.anim_strip_png = animStripPath;
				entry.uv_overlay_png = uvOverlayPath;

				if (report.status === 'fail') hardFailures++;
				const dt = ((Date.now() - t0) / 1000).toFixed(1);
				console.log(
					`[${i + 1}/${catalog.length}] ${ent.category}/${ent.name}.bbmodel -> ${report.status.toUpperCase()} (${reopened.counts.bones}b/${reopened.counts.cubes}c/${reopened.counts.textures}t/${reopened.counts.animations}a, cov=${report.visual.coverage_pct}%, Δanim=${report.visual.anim_motion_delta_pct ?? '-'}%, ${dt}s)`
				);
			} catch (err) {
				hardFailures++;
				entry.status = 'error';
				entry.error = err?.message || String(err);
				console.error(`[${i + 1}/${catalog.length}] ERROR ${ent.category}/${ent.name}: ${entry.error}`);
				await client.rpc('project.close', {}).catch(() => {});
			}

			results.push(entry);
		}
	} finally {
		await client.close().catch(() => {});
	}

	const summary = {
		generated_at: new Date().toISOString(),
		format: 'bedrock',
		blockbench_format_version: '5.0',
		total: results.length,
		passed: results.filter((r) => r.status === 'pass').length,
		warned: results.filter((r) => r.status === 'warn').length,
		failed: results.filter((r) => r.status === 'fail' || r.status === 'error').length,
		by_category: {},
		entities: results,
	};
	for (const r of results) {
		summary.by_category[r.category] = (summary.by_category[r.category] || 0) + 1;
	}

	const manifestPath = path.join(ASSETS_OUT, 'manifest.json');
	if (!opts.only) {
		fs.writeFileSync(manifestPath, JSON.stringify(summary, null, 2), 'utf-8');
	} else {
		fs.writeFileSync(path.join(VERIFY_DIR, 'partial_manifest.json'), JSON.stringify(summary, null, 2), 'utf-8');
	}
	console.log(`\nDONE: total=${summary.total}, pass=${summary.passed}, warn=${summary.warned}, fail=${summary.failed}`);
	if (hardFailures > 0) process.exitCode = 1;
}

main().catch((err) => {
	console.error('Fatal error:', err);
	process.exit(1);
});
