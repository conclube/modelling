import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const WORKSPACE_ROOT = path.resolve(__dirname, '../..');
export const DEFAULT_BLOCKBENCH_DIR = path.join(WORKSPACE_ROOT, 'blockbench-src');
export const DEFAULT_USER_DATA_DIR = path.join(WORKSPACE_ROOT, '.blockbench-mcp-userdata');

export function resolveElectronBinary(blockbenchDir = DEFAULT_BLOCKBENCH_DIR) {
	if (process.platform === 'win32') {
		return path.join(blockbenchDir, 'node_modules', 'electron', 'dist', 'electron.exe');
	}
	if (process.platform === 'darwin') {
		return path.join(blockbenchDir, 'node_modules', 'electron', 'dist', 'Electron.app', 'Contents', 'MacOS', 'Electron');
	}
	return path.join(blockbenchDir, 'node_modules', 'electron', 'dist', 'electron');
}

export class BlockbenchClient {
	constructor(options = {}) {
		this.blockbenchDir = options.blockbenchDir || DEFAULT_BLOCKBENCH_DIR;
		this.userDataDir = options.userDataDir || DEFAULT_USER_DATA_DIR;
		this.headless = options.headless !== false;
		this.useSwiftShader = !!options.useSwiftShader;
		this.externalUrl = options.url || process.env.BB_MCP_URL || null;
		this.externalToken = options.token || process.env.BB_MCP_TOKEN || null;

		this.child = null;
		this.port = null;
		this.token = null;
		this.readyPromise = null;
		this.seq = 1;
		this.stderrBuf = '';
		this.closed = false;
	}

	async ensureReady() {
		if (this.externalUrl && this.externalToken) {
			return;
		}
		if (this.child && this.port && this.token && !this.child.killed) {
			return;
		}
		if (!this.readyPromise) {
			this.readyPromise = this._startElectron().finally(() => {
				this.readyPromise = null;
			});
		}
		return this.readyPromise;
	}

	_startElectron() {
		return new Promise((resolve, reject) => {
			const electronExe = resolveElectronBinary(this.blockbenchDir);
			if (!fs.existsSync(electronExe)) {
				return reject(new Error(`Electron executable not found at: ${electronExe}`));
			}
			const bundlePath = path.join(this.blockbenchDir, 'dist', 'bundle.js');
			if (!fs.existsSync(bundlePath)) {
				return reject(new Error(`Blockbench bundle not found at: ${bundlePath}. Run npm run build-electron in blockbench-src/.`));
			}

			fs.mkdirSync(this.userDataDir, { recursive: true });
			const args = [
				this.blockbenchDir,
				'--mcp-port=0',
				'--userData',
				this.userDataDir,
			];
			if (this.headless) args.push('--mcp-headless');
			if (this.useSwiftShader) {
				args.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
			}

			const env = { ...process.env };
			delete env.ELECTRON_RUN_AS_NODE;

			const child = spawn(electronExe, args, {
				cwd: this.blockbenchDir,
				stdio: ['ignore', 'pipe', 'pipe'],
				env,
				windowsHide: this.headless,
			});
			this.child = child;
			this.stderrBuf = '';

			let settled = false;
			let stdoutLineBuf = '';

			const timer = setTimeout(() => {
				if (settled) return;
				settled = true;
				try { child.kill(); } catch {}
				reject(new Error(`Timed out waiting for Blockbench MCP ready signal. stderr:\n${this.stderrBuf.slice(-2000)}`));
			}, 45000);

			child.stdout.on('data', (chunk) => {
				stdoutLineBuf += chunk.toString('utf8');
				const lines = stdoutLineBuf.split(/\r?\n/);
				stdoutLineBuf = lines.pop() || '';
				for (const line of lines) {
					const marker = 'BLOCKBENCH_MCP_READY ';
					const idx = line.indexOf(marker);
					if (idx !== -1 && !settled) {
						try {
							const info = JSON.parse(line.slice(idx + marker.length).trim());
							this.port = info.port;
							this.token = info.token;
							settled = true;
							clearTimeout(timer);
							resolve(info);
						} catch (err) {
							if (!settled) {
								settled = true;
								clearTimeout(timer);
								reject(new Error(`Failed to parse BLOCKBENCH_MCP_READY: ${err.message}`));
							}
						}
					}
				}
			});

			child.stderr.on('data', (chunk) => {
				this.stderrBuf += chunk.toString('utf8');
				if (this.stderrBuf.length > 16000) {
					this.stderrBuf = this.stderrBuf.slice(-16000);
				}
			});

			child.on('error', (err) => {
				if (!settled) {
					settled = true;
					clearTimeout(timer);
					reject(err);
				}
			});

			child.on('exit', (code, signal) => {
				this.child = null;
				this.port = null;
				this.token = null;
				if (!settled) {
					settled = true;
					clearTimeout(timer);
					reject(new Error(`Blockbench exited prematurely (code=${code}, signal=${signal}). stderr:\n${this.stderrBuf.slice(-2000)}`));
				}
			});
		});
	}

	async rpc(method, params = {}, timeoutMs = 60000) {
		if (this.closed) throw new Error('BlockbenchClient is closed');
		await this.ensureReady();
		const baseUrl = this.externalUrl ? this.externalUrl.replace(/\/+$/, '') : `http://127.0.0.1:${this.port}`;
		const token = this.externalToken || this.token;
		const id = `cli_${Date.now()}_${this.seq++}`;

		const res = await fetch(`${baseUrl}/rpc`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${token}`,
			},
			body: JSON.stringify({ id, method, params, timeoutMs }),
			signal: AbortSignal.timeout(timeoutMs + 5000),
		});

		const payload = await res.json();
		if (!res.ok || !payload.ok) {
			const err = new Error(`Blockbench RPC "${method}" failed: ${payload?.error || res.statusText}`);
			err.payload = payload;
			throw err;
		}
		if (Array.isArray(payload.warnings) && payload.warnings.length > 0 && payload.result && typeof payload.result === 'object' && !Array.isArray(payload.result)) {
			payload.result._warnings = payload.warnings;
		}
		return payload.result;
	}

	async health() {
		await this.ensureReady();
		const baseUrl = this.externalUrl ? this.externalUrl.replace(/\/+$/, '') : `http://127.0.0.1:${this.port}`;
		const res = await fetch(`${baseUrl}/health`);
		return res.json();
	}

	async close() {
		if (this.closed) return;
		this.closed = true;
		if (this.child && this.port && this.token) {
			try {
				await fetch(`http://127.0.0.1:${this.port}/rpc`, {
					method: 'POST',
					headers: {
						'Content-Type': 'application/json',
						Authorization: `Bearer ${this.token}`,
					},
					body: JSON.stringify({ id: 'quit', method: 'app.quit', params: {} }),
					signal: AbortSignal.timeout(3000),
				});
			} catch {}
		}
		if (this.child) {
			const c = this.child;
			this.child = null;
			await new Promise((resolve) => {
				const t = setTimeout(() => {
					try { c.kill('SIGKILL'); } catch {}
					resolve();
				}, 2000);
				c.once('exit', () => {
					clearTimeout(t);
					resolve();
				});
			});
		}
	}
}
