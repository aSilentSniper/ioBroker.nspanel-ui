#!/usr/bin/env node
// NSPanel UI serial bridge: Nextion Editor simulator (virtual COM port) <-> MQTT.
// Usage: node bridge.mjs --port COM11 --mqtt mqtt://localhost:1883 --panel nspanel_dev

import { parseArgs } from 'node:util';
import { SerialPort } from 'serialport';
import mqttLib from 'mqtt';
import { startBridge, BRIDGE_VERSION } from './lib/bridge.mjs';

const { values: args } = parseArgs({
	options: {
		port: { type: 'string' },
		baud: { type: 'string', default: '115200' },
		mqtt: { type: 'string', default: 'mqtt://localhost:1883' },
		user: { type: 'string' },
		pass: { type: 'string' },
		panel: { type: 'string', default: 'nspanel_dev' },
		encoding: { type: 'string', default: 'utf8' },
		list: { type: 'boolean', default: false },
		help: { type: 'boolean', short: 'h', default: false },
	},
});

const log = line => console.log(`${new Date().toLocaleTimeString('de-DE')}  ${line}`);

if (args.list) {
	const ports = await SerialPort.list();
	ports.forEach(p => console.log(`${p.path}\t${p.friendlyName ?? p.manufacturer ?? ''}`));
	process.exit(0);
}

if (args.help || !args.port) {
	console.log(`NSPanel UI Serial-Bridge ${BRIDGE_VERSION}

  --port <COMx>       COM-Port der Bridge (das zweite Ende des com0com-Paars)
  --baud <n>          Baudrate, Standard 115200
  --mqtt <url>        MQTT-Broker, Standard mqtt://localhost:1883
  --user / --pass     Zugangsdaten für den Broker
  --panel <name>      Panel-Topic, Standard nspanel_dev
  --encoding <enc>    utf8 (Standard) oder latin1
  --list              verfügbare COM-Ports anzeigen`);
	process.exit(args.help ? 0 : 1);
}

if (!['utf8', 'latin1'].includes(args.encoding)) {
	console.error('--encoding muss utf8 oder latin1 sein');
	process.exit(1);
}

const port = new SerialPort({ path: args.port, baudRate: Number(args.baud) });
port.on('open', () => log(`${args.port} geöffnet (${args.baud} Baud)`));
port.on('error', err => {
	log(`COM-Port-Fehler: ${err.message}`);
	process.exit(1);
});

const mqtt = mqttLib.connect(args.mqtt, {
	username: args.user,
	password: args.pass,
	clientId: `nspanel-ui-bridge-${args.panel}`,
	will: { topic: `tele/${args.panel}/LWT`, payload: 'Offline', retain: true, qos: 0 },
});
mqtt.on('error', err => log(`MQTT-Fehler: ${err.message}`));
mqtt.on('offline', () => log('MQTT getrennt, versuche neu …'));

const bridge = startBridge({ port, mqtt, panel: args.panel, encoding: args.encoding, log });

const shutdown = async () => {
	log('Beende …');
	await bridge.stop();
	mqtt.end();
	port.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
