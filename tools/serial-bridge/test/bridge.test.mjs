// End-to-end: in-process MQTT broker + mock serial port + bridge.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { Aedes } from 'aedes';
import mqttLib from 'mqtt';
import { SerialPortStream } from '@serialport/stream';
import { MockBinding } from '@serialport/binding-mock';
import { startBridge } from '../lib/bridge.mjs';

const PANEL = 'nspanel_test';
let broker, server, url, port, bridgeClient, testClient, bridge;

/**
 * waits for the next message on a topic
 *
 * @param client
 * @param topic
 */
function nextMessage(client, topic) {
	return new Promise(resolve => {
		const handler = (t, payload) => {
			if (t === topic) {
				client.off('message', handler);
				resolve(payload.toString());
			}
		};
		client.on('message', handler);
	});
}

/**
 * waits until the mock port has received a given number of bytes
 *
 * @param minBytes
 */
async function waitForWrites(minBytes) {
	for (let i = 0; i < 100; i++) {
		if (port.port.recording.length >= minBytes) {
			return port.port.recording;
		}
		await new Promise(r => setTimeout(r, 10));
	}
	throw new Error(`Port hat nur ${port.port.recording.length} Bytes erhalten`);
}

before(async () => {
	broker = await Aedes.createBroker();
	server = createServer(broker.handle);
	server.listen(0);
	await once(server, 'listening');
	url = `mqtt://127.0.0.1:${server.address().port}`;

	MockBinding.createPort('/dev/MOCK0', { record: true, echo: false });
	port = new SerialPortStream({ binding: MockBinding, path: '/dev/MOCK0', baudRate: 115200 });
	await once(port, 'open');

	testClient = await mqttLib.connectAsync(url);
	await testClient.subscribeAsync(`tele/${PANEL}/#`);

	bridgeClient = mqttLib.connect(url);
	const announced = nextMessage(testClient, `tele/${PANEL}/RESULT`);
	bridge = startBridge({ port, mqtt: bridgeClient, panel: PANEL });
	assert.match(await announced, /"NspDrv":\{"ver":"bridge-/);
});

after(async () => {
	await bridge.stop();
	await bridgeClient.endAsync();
	await testClient.endAsync();
	await new Promise(r => port.close(r));
	await new Promise(r => broker.close(r));
	server.close();
	MockBinding.reset();
});

test('NspSend-Liste landet als einzelne Rahmen auf dem Port', async () => {
	port.port.recording = Buffer.alloc(0);
	await testClient.publishAsync(
		`cmnd/${PANEL}/NspSend`,
		JSON.stringify({ m: ['pg~grid6~WOHNZIMMER~21,5°~p17', 'upd~0~wert=22°'] }),
	);
	const expected = Buffer.concat([
		Buffer.from('pg~grid6~WOHNZIMMER~21,5°~p17'),
		Buffer.from([0xff, 0xff, 0xff]),
		Buffer.from('upd~0~wert=22°'),
		Buffer.from([0xff, 0xff, 0xff]),
	]);
	const written = await waitForWrites(expected.length);
	assert.deepEqual(written, expected);
});

test('Roher Nextion-Befehl bekommt den Ende-Marker', async () => {
	port.port.recording = Buffer.alloc(0);
	await testClient.publishAsync(`cmnd/${PANEL}/Nextion`, 'recmod=1\npage 0');
	const written = await waitForWrites(17);
	assert.equal(written.toString('latin1'), 'recmod=1\xff\xff\xffpage 0\xff\xff\xff');
});

test('Event vom Simulator wird als NspRecv veröffentlicht', async () => {
	const result = nextMessage(testClient, `tele/${PANEL}/RESULT`);
	port.port.emitData(Buffer.concat([Buffer.from('btn~p17~1~up'), Buffer.from([0xff, 0xff, 0xff])]));
	assert.deepEqual(JSON.parse(await result), { NspRecv: 'btn~p17~1~up' });
});

test('Nextion-Rückmeldung wird als NspRaw veröffentlicht', async () => {
	const result = nextMessage(testClient, `tele/${PANEL}/RESULT`);
	port.port.emitData(Buffer.from([0x88, 0xff, 0xff, 0xff]));
	assert.deepEqual(JSON.parse(await result), { NspRaw: '88' });
});

test('Ungültiges NspSend bringt die Bridge nicht zum Absturz', async () => {
	port.port.recording = Buffer.alloc(0);
	await testClient.publishAsync(`cmnd/${PANEL}/NspSend`, '{"m": kaputt');
	await testClient.publishAsync(`cmnd/${PANEL}/NspSend`, 'time~20:15~Di');
	const written = await waitForWrites(16);
	assert.equal(written.toString('latin1'), 'time~20:15~Di\xff\xff\xff');
});
