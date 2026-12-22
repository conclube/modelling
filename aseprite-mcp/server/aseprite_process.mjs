import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '../..');
const RUNTIME_LUA = path.join(__dirname, 'lua', 'runtime.lua');

export function resolveAsepriteBinary() {
	const candidates = [
		process.env.ASEPRITE_BIN,
		path.join(WORKSPACE_ROOT, 'aseprite-src', 'build', 'bin', 'aseprite.exe'),
		path.join(WORKSPACE_ROOT, 'aseprite-src', 'build', 'bin', 'aseprite'),
		'C:\\Program Files\\Aseprite\\Aseprite.exe',
		'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Aseprite\\Aseprite.exe',
	].filter(Boolean);
	for (const c of candidates) {
		if (fs.existsSync(c)) return c;
	}
	return 'aseprite';
}

function luaQuote(str) {
	return `"${String(str).replace(/\\/g, '/').replace(/"/g, '\\"')}"`;
}

export class AsepriteClient {
	constructor(options = {}) {
		this.bin = options.bin || resolveAsepriteBinary();
		this.proc = null;
		this.rl = null;
		this.startPromise = null;
		this.queue = Promise.resolve();
		this.nextId = 1;
		this.pending = new Map();
		this.tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aseprite-mcp-'));
		this.stderrBuf = [];
		this.disposed = false;
	}

	async ensureStarted() {
		if (this.proc && !this.proc.killed && this.proc.exitCode === null) {
			return;
		}
		if (this.startPromise) return this.startPromise;
		this.startPromise = this._spawn().finally(() => {
			this.startPromise = null;
		});
		return this.startPromise;
	}

	_spawn() {
		return new Promise((resolve, reject) => {
			this.stderrBuf = [];
			const appDataDir = process.env.ASEPRITE_APPDATA || path.join(WORKSPACE_ROOT, '.aseprite-mcp-appdata');
			fs.mkdirSync(appDataDir, { recursive: true });
			const proc = spawn(this.bin, ['-b', '--shell'], {
				stdio: ['pipe', 'pipe', 'pipe'],
				windowsHide: true,
				env: { ...process.env, APPDATA: appDataDir },
			});
			this.proc = proc;

			let settled = false;
			const timer = setTimeout(() => {
				if (!settled) {
					settled = true;
					this._rejectAll(new Error(`Aseprite --shell startup timed out. stderr: ${this.stderrBuf.join('')}`));
					reject(new Error(`Aseprite --shell startup timed out. stderr: ${this.stderrBuf.join('')}`));
				}
			}, 15000);

			proc.stderr.on('data', (chunk) => {
				this.stderrBuf.push(chunk.toString('utf8'));
				if (this.stderrBuf.length > 50) this.stderrBuf.shift();
			});

			proc.on('error', (err) => {
				clearTimeout(timer);
				this._rejectAll(err);
				if (!settled) {
					settled = true;
					reject(new Error(`Failed to spawn Aseprite (${this.bin}): ${err.message}`));
				}
			});

			proc.on('exit', (code, sig) => {
				clearTimeout(timer);
				const err = new Error(`Aseprite exited (code=${code}, sig=${sig}). stderr: ${this.stderrBuf.join('').trim()}`);
				if (this.proc === proc) this.proc = null;
				this._rejectAll(err);
				if (!settled) {
					settled = true;
					reject(err);
				}
			});

			this.rl = readline.createInterface({ input: proc.stdout });
			this.rl.on('line', (line) => {
				const trimmed = line.trim();
				if (trimmed === '__MCP_RUNTIME_READY__') {
					if (!settled) {
						settled = true;
						clearTimeout(timer);
						resolve();
					}
					return;
				}
				const m = trimmed.match(/^__MCP_RESP:(\d+):(OK|ERR)(?::(.*))?$/);
				if (m) {
					const id = Number(m[1]);
					const status = m[2];
					const msg = m[3] || '';
					const entry = this.pending.get(id);
					if (entry) {
						this.pending.delete(id);
						clearTimeout(entry.timer);
						entry.resolve({ status, msg });
					}
				}
			});

			const bootLine = `dofile(${luaQuote(RUNTIME_LUA)})\n`;
			proc.stdin.write(bootLine);
		});
	}

	_rejectAll(err) {
		for (const [, entry] of this.pending) {
			clearTimeout(entry.timer);
			entry.reject(err);
		}
		this.pending.clear();
	}

	async rpc(method, params = {}, timeoutMs = 45000) {
		const run = async () => {
			await this.ensureStarted();
			const id = this.nextId++;
			const reqPath = path.join(this.tmpDir, `req_${id}.json`);
			const respPath = path.join(this.tmpDir, `resp_${id}.json`);
			fs.writeFileSync(reqPath, JSON.stringify({ method, params }), 'utf8');

			try {
				const { status, msg } = await new Promise((resolve, reject) => {
					const timer = setTimeout(() => {
						this.pending.delete(id);
						reject(new Error(`Aseprite RPC "${method}" timed out after ${timeoutMs}ms`));
					}, timeoutMs);
					this.pending.set(id, { resolve, reject, timer });
					this.proc.stdin.write(`__MCP_CALL(${id}, ${luaQuote(reqPath)}, ${luaQuote(respPath)})\n`);
				});

				if (status !== 'OK') {
					if (fs.existsSync(respPath)) {
						try {
							const body = JSON.parse(fs.readFileSync(respPath, 'utf8'));
							throw new Error(body.error || msg || `Aseprite RPC "${method}" failed`);
						} catch (e) {
							if (e instanceof SyntaxError) throw new Error(msg || `Aseprite RPC "${method}" failed`);
							throw e;
						}
					}
					throw new Error(msg || `Aseprite RPC "${method}" failed`);
				}
				if (!fs.existsSync(respPath)) return null;
				const parsed = JSON.parse(fs.readFileSync(respPath, 'utf8'));
				if (parsed && parsed.ok === false) {
					throw new Error(parsed.error || `Aseprite RPC "${method}" failed`);
				}
				return parsed?.result;
			} finally {
				try { fs.unlinkSync(reqPath); } catch {}
				try { fs.unlinkSync(respPath); } catch {}
			}
		};

		// Serialize RPCs strictly over the single Lua state
		const p = this.queue.then(run, run);
		this.queue = p.then(() => undefined, () => undefined);
		return p;
	}

	openInGui(filePath) {
		const args = filePath ? [filePath] : [];
		const child = spawn(this.bin, args, { detached: true, stdio: 'ignore' });
		child.unref();
		return { launched: true, bin: this.bin, path: filePath || null, pid: child.pid };
	}

	async close() {
		this.disposed = true;
		if (this.proc && !this.proc.killed) {
			try {
				this.proc.stdin.end();
			} catch {}
			await new Promise((resolve) => {
				const t = setTimeout(() => {
					try { this.proc?.kill(); } catch {}
					resolve();
				}, 1500);
				this.proc.once('exit', () => {
					clearTimeout(t);
					resolve();
				});
			});
		}
		try {
			fs.rmSync(this.tmpDir, { recursive: true, force: true });
		} catch {}
	}
}
