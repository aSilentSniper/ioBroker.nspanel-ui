import { expect } from 'chai';
import {
	clean,
	dimMessage,
	hexToRgb565,
	nextBatch,
	normalizeAccent,
	onAccentColor,
	contrastRatio,
	DEFAULT_THEME,
	MIN_TEXT_CONTRAST,
	pageMessage,
	parseEvent,
	parseResult,
	sendPayload,
	plainText,
	swipeOf,
	themeMessage,
	timeMessage,
} from './protocol';

describe('protocol', () => {
	it('converts colors to RGB565', () => {
		expect(hexToRgb565('#0F1115')).to.equal(2178);
		expect(hexToRgb565('#FF6B2C')).to.equal(64325);
		expect(() => hexToRgb565('rot')).to.throw();
	});

	it('builds the theme line: accent and the color on it', () => {
		expect(themeMessage()).to.equal('theme~64325~4226');
		expect(themeMessage('#0000FF')).to.equal(`theme~31~${hexToRgb565('#F2F3F5')}`);
	});

	it('measures the contrast of two colors', () => {
		expect(contrastRatio('#000000', '#FFFFFF')).to.be.closeTo(21, 0.01);
		expect(contrastRatio('#FFFFFF', '#000000')).to.be.closeTo(21, 0.01);
		// accents as text on the tile: violet is too weak, orange is fine
		expect(contrastRatio('#6D28D9', DEFAULT_THEME.tile)).to.be.below(MIN_TEXT_CONTRAST);
		// violet was tested on the panel: bold and well readable
		expect(contrastRatio('#8B5CF6', DEFAULT_THEME.tile)).to.be.above(MIN_TEXT_CONTRAST);
		expect(contrastRatio('#FF6B2C', DEFAULT_THEME.tile)).to.be.above(MIN_TEXT_CONTRAST);
	});

	it('chooses dark or light on the accent color', () => {
		expect(onAccentColor('#FF6B2C')).to.equal('#111111');
		expect(onAccentColor('#FFD60A')).to.equal('#111111');
		expect(onAccentColor('#1E3A8A')).to.equal('#F2F3F5');
		// saturated violet and blue get white, they look darker on the panel than they measure
		expect(onAccentColor('#8B5CF6')).to.equal('#F2F3F5');
		expect(onAccentColor('#3B82F6')).to.equal('#F2F3F5');
		expect(onAccentColor('#34C759')).to.equal('#111111');
		// white on this orange reaches only 2.7:1, dark ink is clearly better
		expect(onAccentColor('#F26B1D')).to.equal('#111111');
		for (const accent of ['#EF4444', '#EC4899', '#8B5CF6', '#3B82F6', '#1E3A8A']) {
			expect(contrastRatio(accent, onAccentColor(accent))).to.be.at.least(MIN_TEXT_CONTRAST);
		}
	});

	it('accepts only real colors as accent', () => {
		expect(normalizeAccent(' #00ff88 ')).to.equal('#00FF88');
		expect(normalizeAccent('rot')).to.equal('#FF6B2C');
		expect(normalizeAccent(undefined)).to.equal('#FF6B2C');
	});

	it('splits long messages into several payloads and keeps the order', () => {
		const messages = Array.from({ length: 40 }, (_, i) => `ab~r~${i}~${'x'.repeat(40)}`);
		const { batch, rest } = nextBatch(messages);
		expect(sendPayload(batch).length).to.be.at.most(900);
		expect(batch.length).to.be.greaterThan(1);
		expect([...batch, ...rest]).to.deep.equal(messages);
		expect(nextBatch(['a'])).to.deep.equal({ batch: ['a'], rest: [] });
		expect(nextBatch(['y'.repeat(2000), 'b']).batch).to.have.length(1);
	});

	it('reads the start of a press', () => {
		expect(parseEvent('dn~0')).to.deep.equal({ type: 'press' });
		// HMI 0.5.0: with the place of the finger
		expect(parseEvent('dn~p2~50~-32')).to.deep.equal({ type: 'press', page: 'p2', x: 50, y: -32 });
	});

	it('reads a damaged message the panel reports', () => {
		expect(parseEvent('bad~b')).to.deep.equal({ type: 'bad', command: 'b' });
	});

	it('replaces separators in user text', () => {
		expect(clean('a~b|c')).to.equal('a-b-c');
		expect(pageMessage('grid6', 'Wohn~zimmer', '21,5°', 'p1')).to.equal('pg~grid6~Wohn-zimmer~21,5°~p1');
	});

	it('builds the time message', () => {
		expect(timeMessage(new Date(2026, 9, 27, 7, 5))).to.equal('time~07:05~Di 27.10.~DIENSTAG 27.10.');
	});

	it('parses panel events', () => {
		expect(parseEvent('hello~0.1.0~0.1~eu~480~320')).to.deep.equal({
			type: 'hello',
			tftVersion: '0.1.0',
			protoVersion: '0.1',
			model: 'eu',
		});
		expect(parseEvent('btn~p1~3~tap')).to.deep.equal({ type: 'btn', page: 'p1', slot: 3, action: 'tap' });
		expect(parseEvent('xy~p2~120~44')).to.deep.equal({ type: 'xy', page: 'p2', x: 120, y: 44 });
		expect(parseEvent('nav~next')).to.deep.equal({ type: 'nav', direction: 'next' });
		expect(parseEvent('btn~p1~x~tap').type).to.equal('unknown');
		expect(parseEvent('wake')).to.deep.equal({ type: 'wake' });
		expect(parseEvent('ss~wake').type).to.equal('unknown');
	});

	it('limits the brightness to 0..100', () => {
		expect(dimMessage(20)).to.equal('dim~20');
		expect(dimMessage(250)).to.equal('dim~100');
		expect(dimMessage(-5)).to.equal('dim~0');
	});

	it('extracts NspRecv from RESULT payloads', () => {
		expect(parseResult('{"NspRecv":"btn~p1~0~tap"}')).to.equal('btn~p1~0~tap');
		expect(parseResult('{"NspRaw":"88"}')).to.equal(undefined);
		expect(parseResult('kein json')).to.equal(undefined);
	});

	it('packs messages for NspSend', () => {
		expect(sendPayload(['a', 'b'])).to.equal('{"m":["a","b"]}');
	});

	it('reads where the finger was lifted and knows a swipe', () => {
		expect(parseEvent('xy~p4~100~50~20~55')).to.deep.equal({
			type: 'xy',
			page: 'p4',
			x: 100,
			y: 50,
			endX: 20,
			endY: 55,
		});
		expect(parseEvent('xy~p4~100~50')).to.deep.equal({ type: 'xy', page: 'p4', x: 100, y: 50 });
		expect(swipeOf({ x: 300, y: 100, endX: 120, endY: 110 })).to.equal(1);
		expect(swipeOf({ x: 100, y: 100, endX: 300, endY: 90 })).to.equal(-1);
		expect(swipeOf({ x: 100, y: 100, endX: 130, endY: 100 })).to.equal(0);
		expect(swipeOf({ x: 100, y: 100, endX: 200, endY: 200 })).to.equal(0);
		expect(swipeOf({ x: 100, y: 100 })).to.equal(0);
	});

	it('replaces typographic characters the panel fonts do not have', () => {
		expect(plainText('unter „Anzeige“ – under “Display”… it’s')).to.equal(
			'unter "Anzeige" - under "Display"... it\'s',
		);
		expect(plainText('Küche 21,5 °C')).to.equal('Küche 21,5 °C');
	});
});
