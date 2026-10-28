import { expect } from 'chai';
import { DEFAULT_ROOMS, floorplanMessages, hitTest, parseRooms, seamBridges } from './floorplan';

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
			DEFAULT_ROOMS.map(r => ({ name: `${r.name}~|`, rects: r.rects, active: false, value: 'AN' })),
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
				active: false,
				value: '',
			},
		]);
		expect(messages).to.deep.equal([
			'fp~clr',
			'fp~r~0~0~100~100~6372~8518~L~~',
			'fp~r~100~50~100~50~6372~8518~~~',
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
});
