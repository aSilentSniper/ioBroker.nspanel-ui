import { expect } from 'chai';
import {
	clean,
	dimMessage,
	hexToRgb565,
	pageMessage,
	parseEvent,
	parseResult,
	sendPayload,
	themeMessage,
	tileMessage,
	timeMessage,
} from './protocol';

describe('protocol', () => {
	it('converts colors to RGB565', () => {
		expect(hexToRgb565('#0F1115')).to.equal(2178);
		expect(hexToRgb565('#FF6B2C')).to.equal(64325);
		expect(() => hexToRgb565('rot')).to.throw();
	});

	it('builds the theme line from the spec', () => {
		expect(themeMessage()).to.equal(
			'theme~bg=2178|tile=6372|tileAlt=8518|text=63390|muted=42359|accent=64325|ok=13867|warn=65185|info=24159',
		);
	});

	it('replaces separators in user text', () => {
		expect(clean('a~b|c')).to.equal('a-b-c');
		expect(pageMessage('grid6', 'Wohn~zimmer', '21,5°', 'p1')).to.equal('pg~grid6~Wohn-zimmer~21,5°~p1');
	});

	it('builds tile messages with the color role', () => {
		expect(tileMessage(2, { label: 'LICHT', value: 'AN', active: true })).to.equal(
			'tile~2~toggle~accent~0~LICHT~AN~',
		);
		expect(tileMessage(0, { label: 'LICHT', value: 'AUS', active: false })).to.equal(
			'tile~0~toggle~tile~0~LICHT~AUS~',
		);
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
});
