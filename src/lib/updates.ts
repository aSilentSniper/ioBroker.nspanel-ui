// Updates from the admin: the panel fetches display software and driver from the adapter over HTTP.
import { createSocket } from 'node:dgram';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { networkInterfaces } from 'node:os';
import { nodeTimers, type TimerHandle, type Timers } from './timers';

export const TFT_FILE = 'nspanel-ui.tft';
export const DRIVER_FILE = 'nspanel-ui.be';

/** the server stops when nobody fetched anything for this long */
const IDLE_MS = 10 * 60 * 1000;

/**
 * Version of the driver in the driver file.
 *
 * @param source content of the Berry file
 */
export function driverVersion(source: string): string {
	return /static\s+VER\s*=\s*"([^"]+)"/.exec(source)?.[1] ?? '';
}

/**
 * Reads a Range header "bytes=<start>-".
 *
 * @param header value of the header
 * @param size file size
 * @returns first byte to send, undefined for the whole file
 */
export function rangeStart(header: string | undefined, size: number): number | undefined {
	const match = /^bytes=(\d+)-$/.exec(header?.trim() ?? '');
	if (!match) {
		return undefined;
	}
	const start = Number(match[1]);
	return start < size ? start : undefined;
}

/**
 * Address of this computer the panel can reach. The operating system knows the route, also into another
 * subnet and past virtual network adapters; a UDP socket asks it without sending anything.
 *
 * @param panelIp address of the panel
 * @returns the address, without a known panel the first own one
 */
export async function addressFor(panelIp: string | undefined): Promise<string | undefined> {
	if (panelIp) {
		const socket = createSocket('udp4');
		try {
			await new Promise<void>((resolve, reject) => {
				socket.once('error', reject);
				socket.connect(9, panelIp, resolve);
			});
			const { address } = socket.address();
			if (address !== '0.0.0.0') {
				return address;
			}
		} catch {
			// no route, try the own addresses
		} finally {
			socket.close();
		}
	}
	return ownAddresses()[0];
}

/** Own IPv4 addresses without loopback. */
export function ownAddresses(): string[] {
	return Object.values(networkInterfaces())
		.flatMap(entries => entries ?? [])
		.filter(entry => entry.family === 'IPv4' && !entry.internal)
		.map(entry => entry.address);
}

/**
 * Topics of the update commands.
 *
 * @param topic Tasmota topic of the panel
 */
export function updateTopics(topic: string): string[] {
	return [`cmnd/${topic}/NspFlash`, `cmnd/${topic}/Br`];
}

/**
 * Commands that start an update of the display software.
 *
 * @param topic Tasmota topic of the panel
 * @param baseUrl address of the file server
 */
export function tftCommand(topic: string, baseUrl: string): { topic: string; payload: string } {
	return { topic: `cmnd/${topic}/NspFlash`, payload: `${baseUrl}/${TFT_FILE}` };
}

/**
 * Command that fetches the driver into the file system of Tasmota and restarts it.
 *
 * @param topic Tasmota topic of the panel
 * @param baseUrl address of the file server
 */
export function driverCommand(topic: string, baseUrl: string): { topic: string; payload: string } {
	return {
		topic: `cmnd/${topic}/Br`,
		payload: `tasmota.urlfetch("${baseUrl}/${DRIVER_FILE}","/${DRIVER_FILE}") tasmota.cmd("Restart 1")`,
	};
}

/** Serves the two update files while an update runs. */
export class UpdateServer {
	private server: Server | undefined;
	private idle: TimerHandle;

	/**
	 * @param folders file name -> folder it lies in
	 * @param port TCP port
	 * @param timers timers of the adapter, so none fires after unload
	 */
	public constructor(
		private readonly folders: Record<string, string>,
		public readonly port: number,
		private readonly timers: Timers = nodeTimers,
	) {}

	/**
	 * Full path of a file, if it was shipped.
	 *
	 * @param name file name
	 */
	public fileOf(name: string): string | undefined {
		const folder = this.folders[name];
		const file = folder ? `${folder}/${name}` : undefined;
		return file && existsSync(file) ? file : undefined;
	}

	/** version of the driver that is shipped */
	public get shippedDriver(): string {
		const file = this.fileOf(DRIVER_FILE);
		return file ? driverVersion(readFileSync(file, 'utf8')) : '';
	}

	/** Starts the server, if it does not run yet. */
	public async start(): Promise<void> {
		this.keepAlive();
		if (this.server) {
			return;
		}
		const server = createServer((request, response) => {
			this.keepAlive();
			const name = decodeURIComponent((request.url ?? '').replace(/^\//, ''));
			const file = this.fileOf(name);
			if (!file) {
				response.writeHead(404).end();
				return;
			}
			const { size } = statSync(file);
			const start = rangeStart(request.headers.range, size);
			const headers = { 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes' };
			if (start === undefined) {
				response.writeHead(200, { ...headers, 'Content-Length': size });
				createReadStream(file).pipe(response);
			} else {
				response.writeHead(206, {
					...headers,
					'Content-Length': size - start,
					'Content-Range': `bytes ${start}-${size - 1}/${size}`,
				});
				createReadStream(file, { start }).pipe(response);
			}
		});
		await new Promise<void>((resolve, reject) => {
			server.once('error', reject);
			server.listen(this.port, () => {
				server.removeListener('error', reject);
				resolve();
			});
		});
		this.server = server;
	}

	private keepAlive(): void {
		if (this.idle) {
			this.timers.clearTimeout(this.idle);
		}
		this.idle = this.timers.setTimeout(() => this.stop(), IDLE_MS);
	}

	/** Stops the server. */
	public stop(): void {
		if (this.idle) {
			this.timers.clearTimeout(this.idle);
			this.idle = undefined;
		}
		this.server?.close();
		this.server = undefined;
	}
}
