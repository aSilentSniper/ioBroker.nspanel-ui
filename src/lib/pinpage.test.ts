import { expect } from 'chai';
import { themeOf } from './draw';
import { isPin, pageNeedsPin, pinHint, pinKeyMessage, pinMessages, pinStateMessage, pinTapAt } from './pinpage';

describe('pin page', () => {
	it('accepts four digits only', () => {
		expect(isPin('1234')).to.equal(true);
		expect(isPin('123')).to.equal(false);
		expect(isPin('12a4')).to.equal(false);
		expect(isPin('')).to.equal(false);
		expect(isPin(undefined)).to.equal(false);
	});

	it('knows the pages that ask for the PIN', () => {
		expect(pageNeedsPin({ type: 'service' })).to.equal(true);
		expect(pageNeedsPin({ type: 'trash', pin: true })).to.equal(true);
		expect(pageNeedsPin({ type: 'trash' })).to.equal(false);
	});

	it('words the hint', () => {
		expect(pinHint(0, undefined)).to.equal('Sperre nach 3 Fehlern');
		expect(pinHint(0, 2)).to.equal('Falsch, noch 2 Versuche');
		expect(pinHint(0, 1)).to.equal('Falsch, noch 1 Versuch');
		expect(pinHint(240001, 2)).to.equal('Gesperrt: noch 5 Min.');
	});

	it('builds the messages', () => {
		const view = { digits: 2, hint: 'x' };
		expect(pinMessages(view)).to.deep.equal(['pn~k~PIN EINGEBEN', 'pn~s~2~x']);
		expect(pinStateMessage(view)).to.equal('pn~s~2~x');
	});

	it('finds the keys', () => {
		expect(pinTapAt(30, 30)).to.deep.equal({ kind: 'back' });
		expect(pinTapAt(240, 40)).to.deep.equal({ kind: 'key', key: '1' });
		expect(pinTapAt(400, 40)).to.deep.equal({ kind: 'key', key: '3' });
		expect(pinTapAt(320, 120)).to.deep.equal({ kind: 'key', key: '5' });
		expect(pinTapAt(240, 260)).to.deep.equal({ kind: 'key', key: 'del' });
		expect(pinTapAt(320, 260)).to.deep.equal({ kind: 'key', key: '0' });
		expect(pinTapAt(400, 260)).to.deep.equal({ kind: 'key', key: 'ok' });
	});

	it('ignores gaps and the area left of the keys', () => {
		expect(pinTapAt(301, 40)).to.equal(undefined);
		expect(pinTapAt(100, 200)).to.equal(undefined);
		expect(pinTapAt(240, 85)).to.equal(undefined);
	});

	it('draws a key dark and lit', () => {
		const theme = themeOf();
		expect(pinKeyMessage('5', true, theme)).to.deep.equal([
			`dr~t~304~88~74~68~${theme.onAccent}~${theme.accent}~1~1~5`,
		]);
		expect(pinKeyMessage('5', false, theme)).to.deep.equal([`dr~t~304~88~74~68~${theme.text}~${theme.tile}~1~1~5`]);
		expect(pinKeyMessage('del', false, theme)).to.deep.equal([
			`dr~t~224~236~74~68~${theme.text}~${theme.tileAlt}~1~1~<`,
		]);
		// OK has the accent color all the time and still has to change
		expect(pinKeyMessage('ok', false, theme)[0]).to.contain(`~${theme.onAccent}~${theme.accent}~`);
		expect(pinKeyMessage('ok', true, theme)[0]).to.contain(`~${theme.bg}~${theme.text}~`);
	});

	it('draws round keys for the display software that has them', () => {
		const theme = { ...themeOf(), centered: true };
		expect(pinKeyMessage('1', true, theme)).to.deep.equal([
			`dr~b~224~14~74~68~${theme.accent}~10`,
			`dr~t~234~24~54~48~${theme.onAccent}~${theme.accent}~1~1~1`,
		]);
	});
});
