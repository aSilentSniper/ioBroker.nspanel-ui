import { expect } from 'chai';
import {
	bootSeason,
	fireworksChangeIn,
	fireworksDue,
	fireworksMessage,
	fireworksOf,
	hasPauses,
	saverDecoration,
	seasonAt,
	seasonCommand,
	seasonConfig,
} from './season';

const AUTO = seasonConfig({});
const day = (month: number, date: number, minute = 0): Date => new Date(2026, month - 1, date, 12, minute);

describe('season', () => {
	it('follows the date, New Year wins over Christmas', () => {
		expect(seasonAt(AUTO, day(11, 30))).to.equal(undefined);
		expect(seasonAt(AUTO, day(12, 1))).to.equal('winter');
		expect(seasonAt(AUTO, day(12, 30))).to.equal('winter');
		expect(seasonAt(AUTO, day(12, 31))).to.equal('silvester');
		expect(seasonAt(AUTO, day(1, 1))).to.equal('silvester');
		expect(seasonAt(AUTO, day(1, 2))).to.equal('winter');
		expect(seasonAt(AUTO, day(1, 6))).to.equal('winter');
		expect(seasonAt(AUTO, day(1, 7))).to.equal(undefined);
	});

	it('leaves out what is switched off', () => {
		const noNewYear = seasonConfig({ seasonSkipped: ['silvester'] });
		expect(seasonAt(noNewYear, day(12, 31))).to.equal('winter');
		const noChristmas = seasonConfig({ seasonSkipped: ['winter'] });
		expect(seasonAt(noChristmas, day(12, 24))).to.equal(undefined);
		expect(seasonAt(noChristmas, day(12, 31))).to.equal('silvester');
		expect(seasonAt(seasonConfig({ seasonMode: 'off' }), day(12, 24))).to.equal(undefined);
	});

	it('keeps the chosen one all year', () => {
		const fixed = seasonConfig({ seasonMode: 'fixed', seasonFixed: 'silvester' });
		expect(seasonAt(fixed, day(7, 1))).to.equal('silvester');
		// the texts belong to their days
		expect(saverDecoration(fixed, day(7, 1, 1), true)?.line).to.equal(undefined);
	});

	it('survives broken settings', () => {
		const config = seasonConfig({ seasonMode: 'x', seasonFixed: 5, seasonSkipped: 'winter' });
		expect(config).to.deep.equal({
			mode: 'auto',
			fixed: 'winter',
			skipped: [],
			boot: true,
			saver: true,
			winter: 'pause',
			pauseEvery: 5,
			pauseSeconds: 20,
			midnight: true,
			midnightAtNight: false,
		});
	});

	it('gives the driver a number, 0 without decoration', () => {
		expect(bootSeason(AUTO, day(12, 24))).to.equal(1);
		expect(bootSeason(AUTO, day(12, 31))).to.equal(2);
		expect(bootSeason(AUTO, day(6, 1))).to.equal(0);
		expect(bootSeason(seasonConfig({ seasonBoot: false }), day(12, 24))).to.equal(0);
		expect(seasonCommand('flur', 1)).to.deep.equal({ topic: 'cmnd/flur/NspSeason', payload: '1' });
	});

	it('counts down in every other minute', () => {
		const line = (month: number, date: number, minute = 1): string | undefined =>
			saverDecoration(AUTO, day(month, date, minute), true)?.line;
		expect(line(12, 1)).to.equal('NOCH 23 MAL SCHLAFEN');
		expect(line(12, 23)).to.equal('NOCH 1 MAL SCHLAFEN');
		expect(line(12, 23, 2)).to.equal(undefined);
		expect(line(12, 24)).to.equal('FROHE WEIHNACHTEN');
		expect(line(12, 27)).to.equal(undefined);
		expect(line(12, 31)).to.equal('GUTEN RUTSCH');
		expect(line(1, 1)).to.equal('FROHES NEUES JAHR');
		expect(line(1, 3)).to.equal(undefined);
	});

	it('hangs up the lights when the display software can', () => {
		expect(saverDecoration(AUTO, day(12, 24), true)?.scene).to.deep.equal(['snw~1']);
		expect(saverDecoration(AUTO, day(12, 24), false)?.scene).to.deep.equal([]);
		expect(saverDecoration(seasonConfig({ seasonSaver: false }), day(12, 24), true)).to.equal(undefined);
		expect(saverDecoration(AUTO, day(6, 1), true)).to.equal(undefined);
	});

	it('has pauses only when chosen and only in the season', () => {
		const pause = seasonConfig({ seasonWinter: 'pause', seasonPauseEvery: 1, seasonPauseSeconds: 300 });
		expect([pause.pauseEvery, pause.pauseSeconds]).to.deep.equal([1, 300]);
		expect(hasPauses(pause, day(12, 24))).to.equal(true);
		expect(hasPauses(pause, day(6, 1))).to.equal(false);
		expect(hasPauses({ ...pause, saver: false }, day(12, 24))).to.equal(false);
		expect(hasPauses(seasonConfig({ seasonWinter: 'lights' }), day(12, 24))).to.equal(false);
		// out of range: the default
		const broken = seasonConfig({ seasonPauseEvery: 0, seasonPauseSeconds: 'x' });
		expect([broken.pauseEvery, broken.pauseSeconds]).to.deep.equal([5, 20]);
	});

	it('has fireworks on January 1st from midnight until six', () => {
		const at = (month: number, date: number, hour: number, minute = 0): Date =>
			new Date(2027, month - 1, date, hour, minute);
		expect(fireworksDue(AUTO, new Date(2026, 11, 31, 23, 59, 59), false)).to.equal(false);
		expect(fireworksDue(AUTO, at(1, 1, 0), false)).to.equal(true);
		expect(fireworksDue(AUTO, at(1, 1, 5, 59), false)).to.equal(true);
		expect(fireworksDue(AUTO, at(1, 1, 6), false)).to.equal(false);
		expect(fireworksDue(AUTO, at(1, 2, 0), false)).to.equal(false);
		// the night mode wins, unless the settings say otherwise
		expect(fireworksDue(AUTO, at(1, 1, 0), true)).to.equal(false);
		expect(fireworksDue(seasonConfig({ seasonMidnightAtNight: true }), at(1, 1, 0), true)).to.equal(true);
		for (const off of [{ seasonMode: 'off' }, { seasonSkipped: ['silvester'] }, { seasonMidnight: false }]) {
			expect(fireworksDue(seasonConfig(off), at(1, 1, 0), false)).to.equal(false);
		}
	});

	it('knows when the fireworks begin and end', () => {
		expect(fireworksChangeIn(new Date(2026, 11, 31, 23, 59, 40))).to.equal(20_000);
		expect(fireworksChangeIn(new Date(2027, 0, 1, 5, 59, 50))).to.equal(10_000);
	});

	it('shows the new year', () => {
		expect(fireworksMessage(fireworksOf(new Date(2027, 0, 1, 0, 0)))).to.equal('fw~2027~FROHES NEUES JAHR');
		// tried out in December
		expect(fireworksOf(new Date(2026, 11, 24)).year).to.equal(2027);
	});
});
