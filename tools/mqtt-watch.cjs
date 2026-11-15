// Reads along on MQTT while a panel is tested: what the adapter sends, what the panel reports. Never publishes.
//
//   node tools/mqtt-watch.cjs [broker-url] [topic ...] [--log file]
//
// Without arguments: mqtt://127.0.0.1:1883 and the panel topics of nspanel-ui.0 in the dev-server.
const fs = require('fs');
const path = require('path');
const { connect } = require('mqtt');

const args = process.argv.slice(2);
const logAt = args.indexOf('--log');
const logFile = logAt >= 0 ? args.splice(logAt, 2)[1] : undefined;
const url = args[0]?.includes('://') ? args.shift() : 'mqtt://127.0.0.1:1883';
let topics = args;

if (topics.length === 0) {
	// panel topics from the dev-server settings
	const objects = path.join(__dirname, '../.dev-server/default/iobroker-data/objects.jsonl');
	for (const line of fs.readFileSync(objects, 'utf8').split('\n')) {
		if (line.includes('"system.adapter.nspanel-ui.0"')) {
			try {
				const entry = JSON.parse(line);
				const native = (entry.v ?? entry.value ?? entry).native;
				if (native?.panels) {
					topics = native.panels.map(panel => panel.topic).filter(Boolean);
				}
			} catch {
				// a line that is no object
			}
		}
	}
}
if (topics.length === 0) {
	console.error('No panel topic found. Usage: node tools/mqtt-watch.cjs [url] <topic> ...');
	process.exit(1);
}

const out = logFile ? fs.createWriteStream(logFile, { flags: 'a' }) : undefined;
const write = text => {
	console.log(text);
	out?.write(`${text}\n`);
};
const time = () => new Date().toISOString().slice(11, 23);
const started = Date.now();
// the broker repeats old values right after subscribing
const SETTLE_MS = 3000;

const client = connect(url, { clientId: `nspanel-watch-${process.pid}`, reconnectPeriod: 5000 });
client.on('connect', () => {
	write(`${time()} connected to ${url}, panels: ${topics.join(', ')}`);
	client.subscribe(topics.flatMap(topic => [`cmnd/${topic}/#`, `stat/${topic}/#`, `tele/${topic}/#`]));
});
client.on('error', error => write(`${time()} error: ${error.message}`));
client.on('close', () => write(`${time()} connection closed`));
client.on('message', (topic, payload) => {
	const [prefix, panel, ...rest] = topic.split('/');
	const way = prefix === 'cmnd' ? 'adapter → panel' : 'panel → adapter';
	let text = payload.toString();
	// many drawing messages: show how many, and the first ones
	if (rest.join('/') === 'NspSend') {
		try {
			const list = JSON.parse(text).m ?? [];
			text = `${list.length} msg: ${list.slice(0, 6).join(' | ')}${list.length > 6 ? ' | …' : ''}`;
		} catch {
			// keep the raw text
		}
	}
	if (text.length > 400) {
		text = `${text.slice(0, 400)} …`;
	}
	const old = Date.now() - started < SETTLE_MS ? ' (old, repeated by the broker)' : '';
	write(`${time()} ${panel} ${way} ${rest.join('/')}: ${text}${old}`);
});
process.on('SIGINT', () => {
	client.end();
	out?.end();
	process.exit(0);
});
