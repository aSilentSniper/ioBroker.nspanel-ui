// UART framing for NSPanel UI, see docs/protocol.md ("UART-Rahmen").
// Every message is its text bytes followed by 0xFF 0xFF 0xFF.

export const TERMINATOR = Buffer.from([0xff, 0xff, 0xff]);

/**
 * Encodes one message for the serial line.
 *
 * @param {string} text message text, e.g. "pg~grid6~WOHNZIMMER~21,5°~p17"
 * @param {'utf8'|'latin1'} encoding character set of the HMI fonts
 * @returns {Buffer}
 */
export function encodeFrame(text, encoding = 'utf8') {
	return Buffer.concat([Buffer.from(text, encoding), TERMINATOR]);
}

/**
 * Splits a byte stream into frames. Feed it chunks as they arrive;
 * it returns every complete frame and keeps the rest for the next call.
 */
export class FrameParser {
	/** @param {number} maxBuffer drop buffered bytes beyond this size (garbage protection) */
	constructor(maxBuffer = 4096) {
		this.buffer = Buffer.alloc(0);
		this.maxBuffer = maxBuffer;
	}

	/**
	 * @param {Buffer} chunk
	 * @returns {Buffer[]} complete frames without the terminator
	 */
	push(chunk) {
		this.buffer = Buffer.concat([this.buffer, chunk]);
		const frames = [];
		let index;
		while ((index = this.buffer.indexOf(TERMINATOR)) !== -1) {
			frames.push(this.buffer.subarray(0, index));
			this.buffer = this.buffer.subarray(index + TERMINATOR.length);
		}
		if (this.buffer.length > this.maxBuffer) {
			this.buffer = Buffer.alloc(0);
		}
		return frames;
	}
}

/**
 * Decides whether a frame is one of our text messages (e.g. "btn~p17~3~tap")
 * or a Nextion return code (e.g. 0x88 "ready").
 *
 * @param {Buffer} frame
 * @param {'utf8'|'latin1'} encoding
 * @returns {{ kind: 'text', text: string } | { kind: 'raw', hex: string }}
 */
export function classifyFrame(frame, encoding = 'utf8') {
	const text = frame.toString(encoding);
	const isText =
		frame.length >= 2 &&
		/^[a-z]/i.test(text) &&
		!text.includes('�') &&
		// no control characters except tab
		![...text].some(ch => {
			const code = ch.charCodeAt(0);
			return (code < 0x20 && code !== 0x09) || code === 0x7f;
		});
	if (isText) {
		return { kind: 'text', text };
	}
	return {
		kind: 'raw',
		hex: [...frame].map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' '),
	};
}

/**
 * Accepts the MQTT payload of cmnd/<panel>/NspSend: either {"m":["…","…"]}
 * or a plain string with one message.
 *
 * @param {string} payload
 * @returns {string[]}
 */
export function parseSendPayload(payload) {
	const trimmed = payload.trim();
	if (trimmed.startsWith('{')) {
		const data = JSON.parse(trimmed);
		if (!Array.isArray(data.m) || !data.m.every(m => typeof m === 'string')) {
			throw new Error('NspSend expects {"m": ["message", ...]}');
		}
		return data.m;
	}
	return trimmed ? [trimmed] : [];
}
