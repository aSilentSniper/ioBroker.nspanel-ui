import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeFrame, FrameParser, classifyFrame, parseSendPayload } from '../lib/framing.mjs';

test('encodeFrame hängt FF FF FF an und kodiert UTF-8', () => {
	const frame = encodeFrame('pg~grid6~21,5°');
	assert.deepEqual([...frame.subarray(-3)], [0xff, 0xff, 0xff]);
	assert.equal(frame.subarray(0, -3).toString('utf8'), 'pg~grid6~21,5°');
});

test('encodeFrame mit latin1 erzeugt ein Byte für °', () => {
	const frame = encodeFrame('21,5°', 'latin1');
	assert.equal(frame.length, 5 + 3);
	assert.equal(frame[4], 0xb0);
});

test('FrameParser setzt zerstückelte Rahmen zusammen', () => {
	const parser = new FrameParser();
	assert.deepEqual(parser.push(Buffer.from('btn~p1')), []);
	const frames = parser.push(
		Buffer.concat([Buffer.from('7~3~tap'), Buffer.from([0xff, 0xff]), Buffer.from([0xff]), Buffer.from('ss~wa')]),
	);
	assert.equal(frames.length, 1);
	assert.equal(frames[0].toString(), 'btn~p17~3~tap');
	const rest = parser.push(Buffer.from([...Buffer.from('ke'), 0xff, 0xff, 0xff]));
	assert.equal(rest[0].toString(), 'ss~wake');
});

test('FrameParser liefert mehrere Rahmen aus einem Block', () => {
	const parser = new FrameParser();
	const frames = parser.push(
		Buffer.concat([encodeFrame('a~1'), Buffer.from([0x88, 0xff, 0xff, 0xff]), encodeFrame('b~2')]),
	);
	assert.deepEqual(
		frames.map(f => f.toString('latin1')),
		['a~1', '\x88', 'b~2'],
	);
});

test('FrameParser verwirft Müll jenseits der Puffergrenze', () => {
	const parser = new FrameParser(8);
	parser.push(Buffer.from('0123456789'));
	assert.equal(parser.buffer.length, 0);
});

test('classifyFrame trennt Text von Nextion-Rückmeldungen', () => {
	assert.deepEqual(classifyFrame(Buffer.from('btn~p17~3~tap')), { kind: 'text', text: 'btn~p17~3~tap' });
	assert.deepEqual(classifyFrame(Buffer.from([0x88])), { kind: 'raw', hex: '88' });
	assert.deepEqual(classifyFrame(Buffer.from([0x00, 0x00, 0x00])), { kind: 'raw', hex: '00 00 00' });
	assert.deepEqual(classifyFrame(Buffer.from([0x1a])), { kind: 'raw', hex: '1A' });
	assert.equal(classifyFrame(Buffer.from('hello~0.1.0~0.1~eu~480~320')).kind, 'text');
});

test('parseSendPayload akzeptiert Liste und einzelnen Text', () => {
	assert.deepEqual(parseSendPayload('{"m":["pg~grid6~X~~p1","tile~0~toggle"]}'), ['pg~grid6~X~~p1', 'tile~0~toggle']);
	assert.deepEqual(parseSendPayload('time~20:15~Di 27.10.'), ['time~20:15~Di 27.10.']);
	assert.deepEqual(parseSendPayload('  '), []);
	assert.throws(() => parseSendPayload('{"m":"falsch"}'));
});
