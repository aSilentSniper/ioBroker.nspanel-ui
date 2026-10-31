import { expect } from 'chai';
import type { ShuttersConfig } from './pages';
import {
	buildShuttersPage,
	DIRECTION,
	directionOf,
	nextShutterPage,
	openPercent,
	shownShutters,
	shutterIds,
	shuttersHeaderMessage,
	shuttersMessages,
	shuttersStatus,
	shutterTapAt,
	shutterWrites,
} from './shutterpage';

const CONFIG: ShuttersConfig = {
	items: [
		{ name: 'Wohnzimmer', group: 'EG', levelId: 'a', stopId: 'a.stop' },
		{ name: 'Küche', group: 'EG', levelId: 'b' },
		{ name: 'Schlafzimmer', group: 'OG', levelId: 'c', setId: 'c.set' },
		{ name: 'Büro', group: 'OG', levelId: 'd', stopId: 'd.stop', invert: true },
		{ name: 'Bad', group: 'OG', levelId: 'e' },
	],
};
const VALUES: Record<string, number> = { a: 100, b: 60, c: 0, d: 65, e: 100 };
const page = buildShuttersPage(
	'ROLLOS',
	CONFIG,
	id => VALUES[id],
	id => (id === 'd' ? DIRECTION.down : DIRECTION.none),
);
const ALL = { filter: 0, page: 0 };

describe('shutter page', () => {
	it('counts in percent open, also for inverted datapoints', () => {
		expect(openPercent(30, false)).to.equal(30);
		expect(openPercent(30, true)).to.equal(70);
		expect(openPercent('40', false)).to.equal(40);
		expect(openPercent(120, false)).to.equal(100);
		expect(openPercent(null, false)).to.equal(undefined);
	});

	it('finds the direction from two positions', () => {
		expect(directionOf(50, 60)).to.equal(DIRECTION.up);
		expect(directionOf(50, 40)).to.equal(DIRECTION.down);
		expect(directionOf(50, 50)).to.equal(DIRECTION.none);
		expect(directionOf(undefined, 50)).to.equal(DIRECTION.none);
	});

	it('shows the status like the design', () => {
		const text = page.items.map(item => [item.text, item.role]);
		expect(text).to.deep.equal([
			['100%', 0],
			['60%', 1],
			['ZU', 2],
			['35%', 3],
			['100%', 0],
		]);
	});

	it('takes the groups in order and shows at most three', () => {
		expect(page.groups).to.deep.equal(['EG', 'OG']);
		const many = buildShuttersPage(
			'R',
			{ items: ['A', 'B', 'C', 'D'].map(group => ({ name: group, group, levelId: group })) },
			() => 0,
		);
		expect(many.groups).to.deep.equal(['A', 'B', 'C']);
	});

	it('shows four tiles per page and filters by group', () => {
		expect(shownShutters(page, ALL).items.map(item => item.name)).to.have.length(4);
		expect(shownShutters(page, ALL).pages).to.equal(2);
		expect(shownShutters(page, { filter: 0, page: 1 }).items.map(item => item.name)).to.deep.equal(['Bad']);
		expect(shownShutters(page, { filter: 1, page: 0 }).items.map(item => item.name)).to.deep.equal([
			'Wohnzimmer',
			'Küche',
		]);
		expect(shownShutters(page, { filter: 1, page: 5 }).at).to.equal(0);
	});

	it('turns the pages and starts over', () => {
		expect(nextShutterPage(page, ALL)).to.deep.equal({ filter: 0, page: 1 });
		expect(nextShutterPage(page, { filter: 0, page: 1 })).to.deep.equal({ filter: 0, page: 0 });
	});

	it('shows the pager only with several pages', () => {
		expect(shuttersHeaderMessage(page, ALL)).to.equal('rm~hdr~ROLLOS~1 / 2');
		expect(shuttersHeaderMessage(page, { filter: 1, page: 0 })).to.equal('rm~hdr~ROLLOS~');
	});

	it('always builds the same number of messages', () => {
		const messages = shuttersMessages(page, { filter: 1, page: 0 });
		expect(messages).to.deep.equal([
			'rl~bar~ALLE|EG|OG~1',
			'rl~t~0~Wohnzimmer~100%~0~0~1',
			'rl~t~1~Küche~60%~1~0~0',
			'rl~t~2~',
			'rl~t~3~',
		]);
		expect(shuttersMessages(page, ALL)[4]).to.equal('rl~t~3~Büro~35%~3~2~1');
	});

	it('knows the header and the filter bar', () => {
		expect(shutterTapAt(page, ALL, 30, 30)).to.deep.equal({ kind: 'back' });
		expect(shutterTapAt(page, ALL, 400, 30)).to.deep.equal({ kind: 'next' });
		expect(shutterTapAt(page, { filter: 1, page: 0 }, 400, 30)).to.equal(undefined);
		expect(shutterTapAt(page, ALL, 100, 90)).to.deep.equal({ kind: 'filter', filter: 1 });
		expect(shutterTapAt(page, ALL, 260, 90)).to.equal(undefined);
	});

	it('sends the commands of the bar to the shown group', () => {
		expect(shutterTapAt(page, { filter: 1, page: 0 }, 310, 90)).to.deep.equal({
			kind: 'command',
			items: [0, 1],
			command: 'up',
		});
		expect(shutterTapAt(page, ALL, 370, 90)).to.deep.equal({ kind: 'command', items: [0, 3], command: 'stop' });
		expect(shutterTapAt(page, ALL, 420, 90)).to.deep.equal({
			kind: 'command',
			items: [0, 1, 2, 3, 4],
			command: 'down',
		});
	});

	it('knows the buttons of a tile, a moving one stops', () => {
		expect(shutterTapAt(page, ALL, 140, 170)).to.deep.equal({ kind: 'command', items: [0], command: 'up' });
		expect(shutterTapAt(page, ALL, 190, 170)).to.deep.equal({ kind: 'command', items: [0], command: 'down' });
		expect(shutterTapAt(page, ALL, 414, 260)).to.deep.equal({ kind: 'command', items: [3], command: 'stop' });
		expect(shutterTapAt(page, ALL, 40, 170)).to.equal(undefined);
		expect(shutterTapAt(page, { filter: 1, page: 0 }, 140, 260)).to.equal(undefined);
	});

	it('writes the right values', () => {
		expect(shutterWrites(CONFIG, [0], 'up')).to.deep.equal([{ id: 'a', value: 100 }]);
		expect(shutterWrites(CONFIG, [2], 'down')).to.deep.equal([{ id: 'c.set', value: 0 }]);
		expect(shutterWrites(CONFIG, [3], 'up')).to.deep.equal([{ id: 'd', value: 0 }]);
		expect(shutterWrites(CONFIG, [3], 'down')).to.deep.equal([{ id: 'd', value: 100 }]);
		expect(shutterWrites(CONFIG, [3], 'stop')).to.deep.equal([{ id: 'd.stop', value: true }]);
		expect(shutterWrites(CONFIG, [1, 9], 'stop')).to.deep.equal([]);
	});

	it('lists the datapoints and says how many are open', () => {
		expect(shutterIds(CONFIG)).to.deep.equal(['a', 'b', 'c', 'd', 'e']);
		expect(shuttersStatus(CONFIG, id => VALUES[id]).status).to.equal('4 von 5 offen');
		expect(shuttersStatus(CONFIG, id => (id === 'd' ? 100 : 0)).status).to.equal('alle zu');
		expect(shuttersStatus(undefined, () => 0).status).to.equal('keine Rollos');
	});
});
