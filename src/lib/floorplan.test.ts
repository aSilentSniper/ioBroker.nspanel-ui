import { expect } from 'chai';
import { DEFAULT_ROOMS, floorplanMessages, hitTest, parseRooms } from './floorplan';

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
});
