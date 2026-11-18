import { expect } from 'chai';
import { drawnTapAt, themeOf } from './draw';
import { signed, TOUCH_TARGETS, touchResult, touchTestPage } from './touchtest';

describe('touch test', () => {
	it('averages the shift and its spread', () => {
		const taps = TOUCH_TARGETS.map((target, i) => ({ x: target.x + 10 + (i === 0 ? 4 : 0), y: target.y + 20 }));
		expect(touchResult(taps)).to.deep.equal({ dx: 11, dy: 20, spread: 3 });
		expect(touchResult([])).to.equal(undefined);
	});

	it('writes the correction with its sign', () => {
		expect(signed(12)).to.equal('+12');
		expect(signed(-3)).to.equal('-3');
		expect(signed(0)).to.equal('0');
	});

	it('shows one cross after the other, then the correction', () => {
		const theme = themeOf();
		const first = touchTestPage(theme, []).groups.flat();
		expect(first.some(message => message.includes('1 / 5'))).to.equal(true);
		const taps = TOUCH_TARGETS.map(target => ({ x: target.x + 12, y: target.y - 5 }));
		const done = touchTestPage(theme, taps);
		expect(done.groups.flat().some(message => message.includes('X -12   Y +5'))).to.equal(true);
		expect(drawnTapAt(done, 240, 260)?.action).to.equal('again');
	});
});
