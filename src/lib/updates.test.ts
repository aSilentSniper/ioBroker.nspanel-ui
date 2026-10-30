import { expect } from 'chai';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isOlder } from './protocol';
import {
	addressFor,
	driverCommand,
	driverVersion,
	ownAddresses,
	rangeStart,
	tftCommand,
	updateTopics,
	UpdateServer,
} from './updates';

function fetch(port: number, path: string, range?: string): Promise<{ status?: number; body: string }> {
	return new Promise((resolve, reject) => {
		get({ port, path, headers: range ? { Range: range } : {} }, response => {
			let body = '';
			response.on('data', chunk => (body += chunk));
			response.on('end', () => resolve({ status: response.statusCode, body }));
		}).on('error', reject);
	});
}

describe('updates', () => {
	it('reads the driver version', () => {
		expect(driverVersion('class X\n  static VER = "0.1.2"\nend')).to.equal('0.1.2');
		expect(driverVersion('nothing')).to.equal('');
	});

	it('compares versions by number', () => {
		expect(isOlder('0.1.10', '0.2.0')).to.equal(true);
		expect(isOlder('0.2.0', '0.2.0')).to.equal(false);
		expect(isOlder('0.10.0', '0.2.0')).to.equal(false);
		expect(isOlder(undefined, '0.2.0')).to.equal(true);
	});

	it('reads the range the driver asks for', () => {
		expect(rangeStart('bytes=100-', 1000)).to.equal(100);
		expect(rangeStart('bytes=1000-', 1000)).to.equal(undefined);
		expect(rangeStart(undefined, 1000)).to.equal(undefined);
	});

	it('asks the system for the own address on the way to the panel', async () => {
		expect(await addressFor('127.0.0.1')).to.equal('127.0.0.1');
		expect(await addressFor(undefined)).to.equal(ownAddresses()[0]);
	});

	it('lists the commands that must not come back after a reconnect', () => {
		expect(updateTopics('flur')).to.deep.equal(['cmnd/flur/NspFlash', 'cmnd/flur/Br']);
	});

	it('builds the update commands', () => {
		expect(tftCommand('flur', 'http://1.2.3.4:8088')).to.deep.equal({
			topic: 'cmnd/flur/NspFlash',
			payload: 'http://1.2.3.4:8088/nspanel-ui.tft',
		});
		const driver = driverCommand('flur', 'http://1.2.3.4:8088');
		expect(driver.topic).to.equal('cmnd/flur/Br');
		expect(driver.payload).to.contain('tasmota.urlfetch("http://1.2.3.4:8088/nspanel-ui.be","/nspanel-ui.be")');
		expect(driver.payload).to.contain('Restart 1');
	});

	it('serves the files with ranges and nothing else', async () => {
		const folder = mkdtempSync(join(tmpdir(), 'nsp-'));
		writeFileSync(join(folder, 'nspanel-ui.tft'), '0123456789');
		const server = new UpdateServer({ 'nspanel-ui.tft': folder }, 18765);
		await server.start();
		try {
			expect(await fetch(18765, '/nspanel-ui.tft')).to.deep.equal({ status: 200, body: '0123456789' });
			expect(await fetch(18765, '/nspanel-ui.tft', 'bytes=4-')).to.deep.equal({ status: 206, body: '456789' });
			expect((await fetch(18765, '/../secret')).status).to.equal(404);
			expect((await fetch(18765, '/nspanel-ui.be')).status).to.equal(404);
		} finally {
			server.stop();
			rmSync(folder, { recursive: true });
		}
	});
});
