// Connects one serial port (the Nextion Editor simulator on a virtual COM port)
// with MQTT, using the same topics as the Tasmota Berry driver.

import { encodeFrame, FrameParser, classifyFrame, parseSendPayload } from './framing.mjs';

export const BRIDGE_VERSION = '0.1.0';

/**
 * @param {object} options
 * @param {import('serialport').SerialPort} options.port opened (or opening) serial port
 * @param {import('mqtt').MqttClient} options.mqtt connected (or connecting) MQTT client
 * @param {string} options.panel panel topic, e.g. "nspanel_dev"
 * @param {'utf8'|'latin1'} [options.encoding]
 * @param {(line: string) => void} [options.log]
 * @returns {{ stop: () => Promise<void> }}
 */
export function startBridge({ port, mqtt, panel, encoding = 'utf8', log = () => {} }) {
	const topics = {
		send: `cmnd/${panel}/NspSend`,
		nextion: `cmnd/${panel}/Nextion`,
		info: `cmnd/${panel}/NspInfo`,
		result: `tele/${panel}/RESULT`,
		lwt: `tele/${panel}/LWT`,
	};
	const parser = new FrameParser();

	const publishResult = obj => mqtt.publish(topics.result, JSON.stringify(obj));

	const publishDriver = () => publishResult({ NspDrv: { ver: `bridge-${BRIDGE_VERSION}` } });

	const writeFrame = text => {
		log(`→ panel  ${text}`);
		port.write(encodeFrame(text, encoding));
	};

	const onConnect = () => {
		mqtt.subscribe([topics.send, topics.nextion, topics.info]);
		mqtt.publish(topics.lwt, 'Online', { retain: true });
		publishDriver();
		log(`MQTT verbunden, Topics cmnd/${panel}/… und tele/${panel}/…`);
	};

	const onMessage = (topic, payload) => {
		const text = payload.toString('utf8');
		try {
			if (topic === topics.send) {
				parseSendPayload(text).forEach(writeFrame);
			} else if (topic === topics.nextion) {
				text.split(/\r?\n/)
					.filter(line => line.trim())
					.forEach(writeFrame);
			} else if (topic === topics.info) {
				publishDriver();
			}
		} catch (err) {
			log(`Fehler in ${topic}: ${err.message}`);
		}
	};

	const onData = chunk => {
		for (const frame of parser.push(chunk)) {
			const result = classifyFrame(frame, encoding);
			if (result.kind === 'text') {
				log(`← panel  ${result.text}`);
				publishResult({ NspRecv: result.text });
			} else {
				log(`← panel  [roh] ${result.hex}`);
				publishResult({ NspRaw: result.hex });
			}
		}
	};

	mqtt.on('connect', onConnect);
	mqtt.on('message', onMessage);
	port.on('data', onData);
	if (mqtt.connected) {
		onConnect();
	}

	return {
		stop: async () => {
			port.off('data', onData);
			mqtt.off('message', onMessage);
			mqtt.off('connect', onConnect);
			if (mqtt.connected) {
				await mqtt.publishAsync(topics.lwt, 'Offline', { retain: true });
			}
		},
	};
}
