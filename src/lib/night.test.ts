import { expect } from 'chai';
import { isNight, parseClock } from './night';

function at(hours: number, minutes: number): Date {
	return new Date(2026, 9, 29, hours, minutes);
}

describe('night', () => {
	it('reads clock times', () => {
		expect(parseClock('23:00')).to.equal(1380);
		expect(parseClock(' 6:30 ')).to.equal(390);
		expect(parseClock('24:00')).to.equal(undefined);
		expect(parseClock('abc')).to.equal(undefined);
		expect(parseClock(undefined)).to.equal(undefined);
	});

	it('knows a night that passes midnight', () => {
		expect(isNight(at(22, 59), '23:00', '06:00')).to.equal(false);
		expect(isNight(at(23, 0), '23:00', '06:00')).to.equal(true);
		expect(isNight(at(3, 0), '23:00', '06:00')).to.equal(true);
		expect(isNight(at(5, 59), '23:00', '06:00')).to.equal(true);
		expect(isNight(at(6, 0), '23:00', '06:00')).to.equal(false);
		expect(isNight(at(12, 0), '23:00', '06:00')).to.equal(false);
	});

	it('knows a window inside one day', () => {
		expect(isNight(at(12, 30), '12:00', '13:00')).to.equal(true);
		expect(isNight(at(13, 0), '12:00', '13:00')).to.equal(false);
	});

	it('is never night without a valid window', () => {
		expect(isNight(at(3, 0), '06:00', '06:00')).to.equal(false);
		expect(isNight(at(3, 0), 'x', '06:00')).to.equal(false);
	});
});
