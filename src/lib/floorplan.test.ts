import { expect } from 'chai';
import {
	DEFAULT_ROOMS,
	floorNames,
	floorOf,
	floorplanMessages,
	headerMessage,
	hitTest,
	parseRooms,
	seamBridges,
	tabAt,
} from './floorplan';

describe('floorplan', () => {
	it('uses the default plan for empty settings', () => {
		expect(parseRooms('  ').rooms).to.equal(DEFAULT_ROOMS);
	});

	it('reads rooms from JSON', () => {
		const { rooms, error } = parseRooms('[{"name":"A","rects":[[0,0,10,10]],"stateId":"x.y"}]');
		expect(error).to.equal(undefined);
		expect(rooms).to.deep.equal([{ id: '0', name: 'A', rects: [[0, 0, 10, 10]], stateId: 'x.y' }]);
	});

	it('falls back to the default plan and reports the problem', () => {
		for (const bad of ['{', '{"a":1}', '[{"name":"A"}]', '[{"name":"A","rects":[[1,2,3]]}]']) {
			const result = parseRooms(bad);
			expect(result.error, bad).to.be.a('string');
			expect(result.rooms).to.equal(DEFAULT_ROOMS);
		}
	});

	it('finds the room under a tap, also for L-shaped rooms', () => {
		const rooms = [
			{ rects: [[0, 0, 10, 10]] as [number, number, number, number][] },
			{
				rects: [
					[20, 0, 10, 10],
					[20, 10, 30, 10],
				] as [number, number, number, number][],
			},
		];
		expect(hitTest(rooms, 5, 5)).to.equal(0);
		expect(hitTest(rooms, 45, 15)).to.equal(1);
		expect(hitTest(rooms, 15, 5)).to.equal(-1);
		expect(hitTest(rooms, 10, 5)).to.equal(-1);
	});

	it('keeps every message short and strips separators from names', () => {
		const messages = floorplanMessages(
			DEFAULT_ROOMS.map(r => ({
				name: `${r.name}~|`,
				rects: r.rects,
				floor: 'EG',
				active: false,
				temp: '21,5°',
				window: false,
				opens: 'light',
			})),
		);
		expect(messages[0]).to.equal('fp~clr');
		expect(messages.at(-1)).to.equal('fp~done');
		for (const m of messages) {
			expect(Buffer.byteLength(m)).to.be.lessThan(512);
		}
		expect(messages[1]).to.contain('WOHNEN--');
	});

	it('bridges the seam between touching rectangles of one room', () => {
		// L shape: tall part on the left, short part right of its lower half
		expect(
			seamBridges([
				[0, 0, 100, 100],
				[100, 50, 100, 50],
			]),
		).to.deep.equal([[98, 52, 4, 46]]);
		// stacked: wide part on top, narrow part below
		expect(
			seamBridges([
				[0, 0, 100, 40],
				[20, 40, 60, 40],
			]),
		).to.deep.equal([[22, 38, 56, 4]]);
		// small gap between the parts (4 px): the strip fills the gap and both borders
		expect(
			seamBridges([
				[0, 0, 50, 50],
				[54, 0, 50, 40],
			]),
		).to.deep.equal([[48, 2, 8, 36]]);
		expect(
			seamBridges([
				[54, 0, 50, 40],
				[0, 0, 50, 50],
			]),
		).to.deep.equal([[48, 2, 8, 36]]);
		// stacked with a gap
		expect(
			seamBridges([
				[0, 0, 60, 40],
				[10, 44, 40, 30],
			]),
		).to.deep.equal([[12, 38, 36, 8]]);
		// too far apart, or touching in one corner only
		expect(
			seamBridges([
				[0, 0, 50, 50],
				[70, 0, 50, 50],
			]),
		).to.deep.equal([]);
		expect(
			seamBridges([
				[0, 0, 50, 50],
				[50, 50, 50, 50],
			]),
		).to.deep.equal([]);
	});

	it('sends the bridges after the rectangles of the room', () => {
		const messages = floorplanMessages([
			{
				name: 'L',
				rects: [
					[0, 0, 100, 100],
					[100, 50, 100, 50],
				],
				floor: 'EG',
				active: false,
				temp: '',
				window: false,
				opens: 'light',
			},
		]);
		expect(messages).to.deep.equal([
			'fp~clr',
			'fp~r~0~0~100~100~6372~8518~L~~0~0~',
			'fp~r~100~50~100~50~6372~8518~~~0~0~',
			'fp~b~98~52~4~46~6372',
			'fp~done',
		]);
	});

	it('counts a tap in the gap between two parts as the room', () => {
		const rooms = [
			{
				rects: [
					[0, 0, 50, 50],
					[54, 0, 50, 50],
				] as [number, number, number, number][],
			},
		];
		expect(hitTest(rooms, 52, 20)).to.equal(0);
		expect(hitTest(rooms, 52, 1)).to.equal(-1);
	});

	it('reads floor, temperature and windows of a room', () => {
		const { rooms } = parseRooms(
			'[{"name":"A","rects":[[0,0,10,10]],"floor":"OG","tempId":"t.1","windowIds":["w.1","","w.2"]}]',
		);
		expect(rooms[0].floor).to.equal('OG');
		expect(rooms[0].tempId).to.equal('t.1');
		expect(rooms[0].windowIds).to.deep.equal(['w.1', 'w.2']);
	});

	it('works out the floors', () => {
		expect(floorNames(['EG', ' OG ', ''], [])).to.deep.equal(['EG', 'OG']);
		expect(floorNames(['EG'], [{ floor: 'DG' }, { floor: 'EG' }, {}])).to.deep.equal(['EG', 'DG']);
		expect(floorNames([], [])).to.deep.equal(['EG']);
		expect(floorOf({}, ['EG', 'OG'])).to.equal('EG');
		expect(floorOf({ floor: 'OG' }, ['EG', 'OG'])).to.equal('OG');
		expect(floorOf({ floor: 'XX' }, ['EG', 'OG'])).to.equal('EG');
	});

	it('builds the header and finds its tabs', () => {
		expect(headerMessage('HAUS', ['EG', 'OG', 'DG', 'X'], 1)).to.equal('fp~hdr~HAUS~EG|OG|DG~1');
		expect(tabAt(140, 30, 2)).to.equal(0);
		expect(tabAt(190, 30, 2)).to.equal(1);
		expect(tabAt(190, 30, 1)).to.equal(-1);
		expect(tabAt(140, 60, 2)).to.equal(-1);
		expect(tabAt(300, 30, 2)).to.equal(-1);
	});

	it('shows temperature only in rooms with enough space and marks lit rooms', () => {
		const messages = floorplanMessages([
			{
				name: 'A',
				rects: [[0, 0, 100, 100]],
				floor: 'EG',
				active: true,
				temp: '20,0°',
				window: true,
				opens: 'light',
			},
			{
				name: 'B',
				rects: [[0, 0, 100, 40]],
				floor: 'EG',
				active: false,
				temp: '20,0°',
				window: false,
				opens: 'light',
			},
		]);
		expect(messages[1]).to.match(/~A~20,0°~1~1~$/);
		expect(messages[2]).to.match(/~B~~0~0~$/);
	});

	it('draws tiles of a page with symbol and status, orange when attention is needed', () => {
		const tile = (active: boolean): string[] =>
			floorplanMessages([
				{
					name: 'Müll',
					rects: [[0, 0, 136, 96]],
					floor: '',
					active,
					temp: '',
					window: false,
					opens: 'page:muell',
					page: { icon: 0, status: 'morgen: Gelber Sack' },
				},
			]);
		expect(tile(false)[1]).to.equal('fp~r~0~0~136~96~6372~8518~Müll~~0~0~1~morgen: Gelber Sack');
		expect(tile(true)[1]).to.equal('fp~r~0~0~136~96~64325~64325~Müll~~1~0~1~morgen: Gelber Sack');
	});
});
