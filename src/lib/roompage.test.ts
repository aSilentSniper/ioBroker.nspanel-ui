import { expect } from 'chai';
import { parseRooms } from './floorplan';
import type { RoomConfig, RoomTileConfig as RoomConfigTile } from './floorplan';
import {
	buildRoomPage,
	buttonRelease,
	buildTile,
	opensOf,
	roomHasFunction,
	roomHeaderMessage,
	roomTapAt,
	roomTileMessage,
	tileHasSettings,
	tileRect,
	tilesOf,
	emptyIds,
	tileWrites,
	withoutTypeSettings,
} from './roompage';

const ROOM: RoomConfig = {
	id: 'w',
	name: 'Wohnzimmer',
	rects: [[0, 0, 100, 100]],
	stateId: 'l1',
	windowIds: ['w1', 'w2'],
	tempId: 't',
	humId: 'h',
};

describe('room page', () => {
	it('uses light and windows of the floor plan when no tiles are configured', () => {
		expect(tilesOf(ROOM).map(t => t.type)).to.deep.equal(['light', 'window']);
		expect(opensOf(ROOM)).to.equal('room');
		expect(opensOf({ ...ROOM, stateId: undefined, windowIds: undefined })).to.equal('light');
		expect(opensOf({ ...ROOM, opens: 'light' })).to.equal('light');
	});

	it('builds title, chip and tiles', () => {
		const values: Record<string, ioBroker.StateValue> = { l1: true, w1: false, w2: true, t: 21.5, h: 48.2 };
		const page = buildRoomPage(ROOM, id => values[id]);
		expect(page.title).to.equal('WOHNZIMMER');
		expect(page.chip).to.equal('21,5°  48 %');
		expect(page.tiles[0]).to.include({ big: '1 AN', sub: '1 Lampe', active: true });
		expect(page.tiles[1]).to.include({ big: '1 OFFEN', sub: '2 Kontakte', role: 'warn' });
		expect(roomHeaderMessage(page)).to.equal('rm~hdr~WOHNZIMMER~21,5°  48 %');
		expect(roomTileMessage(0, page.tiles[0])).to.equal('rm~t~0~1~LICHT~1 AN~1 Lampe~text~0~L');
	});

	it('shows shutter level and heating setpoint', () => {
		const room: RoomConfig = {
			...ROOM,
			tiles: [
				{ type: 'shutter', id: 's' },
				{ type: 'heating', id: 'sp' },
			],
		};
		const values: Record<string, ioBroker.StateValue> = { s: 100, sp: 22 };
		const page = buildRoomPage(room, id => values[id]);
		expect(page.tiles[0]).to.include({ big: '100%', buttons: 1 });
		expect(page.tiles[1]).to.include({ big: '22°', buttons: 2, role: 'accent' });
	});

	it('shows free values and switches (wallbox, energy)', () => {
		const get = (id: string): ioBroker.StateValue =>
			({ p: 7400, soc: 83.4, kwh: 12.345, on: true, txt: 'Laedt' })[id] ?? null;
		const tile = (extra: object): ReturnType<typeof buildTile> =>
			buildTile({ type: 'value', slot: 0, ...extra }, get);
		expect(tile({ id: 'p', unit: 'W', name: 'Wallbox', sub: 'Ladeleistung' })).to.include({
			label: 'WALLBOX',
			big: '7,4 kW',
			sub: 'Ladeleistung',
		});
		expect(tile({ id: 'soc', unit: '%' }).big).to.equal('83,4%');
		expect(tile({ id: 'kwh', unit: 'kWh', decimals: 2 }).big).to.equal('12,35 kWh');
		expect(tile({ id: 'txt' }).big).to.equal('Laedt');
		expect(tile({ id: 'on' }).big).to.equal('AN');
		expect(tile({ id: 'missing', unit: 'W' }).big).to.equal('--');
		expect(tile({}).sub).to.equal('kein Datenpunkt');
		const sw = buildTile({ type: 'switch', id: 'on', slot: 1 }, get);
		expect(sw).to.include({ big: 'AN', active: true });
		expect(tileWrites({ type: 'switch', id: 'on' }, 'body', get)).to.deep.equal([{ id: 'on', value: false }]);
	});

	it('finds the tapped tile, button and the back arrow', () => {
		const room: RoomConfig = { ...ROOM, tiles: [{ type: 'light' }, { type: 'shutter', id: 's' }] };
		const page = buildRoomPage(room, () => null);
		expect(roomTapAt(page.tiles, 30, 30)).to.deep.equal({ kind: 'back' });
		expect(roomTapAt(page.tiles, 60, 100)).to.deep.equal({ kind: 'tile', slot: 0, part: 'body' });
		const [x, y] = tileRect(1);
		expect(roomTapAt(page.tiles, x + 30, y + 90)).to.deep.equal({ kind: 'tile', slot: 1, part: 'first' });
		expect(roomTapAt(page.tiles, x + 100, y + 90)).to.deep.equal({ kind: 'tile', slot: 1, part: 'second' });
		expect(roomTapAt(page.tiles, x + 60, y + 40)).to.equal(undefined);
		// buttons hit in their half of the tile, from 16 pixels above them to the bottom: at least 44 high
		expect(roomTapAt(page.tiles, x + 5, y + 65)).to.deep.equal({ kind: 'tile', slot: 1, part: 'first' });
		expect(roomTapAt(page.tiles, x + 137, y + 115)).to.deep.equal({ kind: 'tile', slot: 1, part: 'second' });
		expect(roomTapAt(page.tiles, x + 70, y + 63)).to.equal(undefined);
		expect(roomTapAt(page.tiles, tileRect(2)[0] + 10, 100)).to.equal(undefined);
	});

	it('turns taps into datapoint writes', () => {
		const values: Record<string, ioBroker.StateValue> = { a: true, b: false, sp: 22, mu: false };
		const get = (id: string): ioBroker.StateValue | undefined => values[id];
		expect(tileWrites({ type: 'light', ids: ['a', 'b'] }, 'body', get)).to.deep.equal([
			{ id: 'a', value: false },
			{ id: 'b', value: false },
		]);
		expect(tileWrites({ type: 'light', ids: ['b'] }, 'body', get)).to.deep.equal([{ id: 'b', value: true }]);
		expect(tileWrites({ type: 'socket', ids: ['b'] }, 'body', get)).to.deep.equal([{ id: 'b', value: true }]);
		expect(buildTile({ type: 'socket', ids: ['a'] }, get)).to.include({
			big: 'AN',
			label: 'STECKDOSE',
			active: true,
		});
		expect(buildTile({ type: 'socket', ids: ['a'], powerId: 'p' }, id => (id === 'p' ? 1234 : true))).to.include({
			sub: '1,2 kW',
		});
		expect(buildTile({ type: 'socket', ids: ['a'], powerId: 'p' }, id => (id === 'p' ? 42.4 : true))).to.include({
			sub: '42 W',
		});
		expect(tileWrites({ type: 'shutter', id: 's' }, 'first', get)).to.deep.equal([{ id: 's', value: 100 }]);
		expect(tileWrites({ type: 'shutter', id: 's' }, 'second', get)).to.deep.equal([{ id: 's', value: 0 }]);
		// a datapoint of its own for moving
		expect(tileWrites({ type: 'shutter', id: 's', setId: 'go' }, 'first', get)).to.deep.equal([
			{ id: 'go', value: 100 },
		]);
		expect(tileWrites({ type: 'heating', id: 'sp' }, 'second', get)).to.deep.equal([{ id: 'sp', value: 22.5 }]);
		expect(tileWrites({ type: 'heating', id: 'sp' }, 'first', get)).to.deep.equal([{ id: 'sp', value: 21.5 }]);
		expect(tileWrites({ type: 'music', id: 'mu' }, 'body', get)).to.deep.equal([{ id: 'mu', value: true }]);
		expect(tileWrites({ type: 'window', ids: ['a'] }, 'body', get)).to.deep.equal([]);
	});
});

describe('room page places', () => {
	it('keeps own places, fills gaps and moves clashes to the next free place', () => {
		const room: RoomConfig = {
			id: 'x',
			name: 'X',
			rects: [[0, 0, 10, 10]],
			tiles: [{ type: 'light', slot: 4 }, { type: 'shutter', slot: 4 }, { type: 'music' }],
		};
		expect(tilesOf(room).map(t => t.slot)).to.deep.equal([4, 0, 1]);
		const page = buildRoomPage(room, () => null);
		expect(page.tiles.map(t => t.slot)).to.deep.equal([4, 0, 1]);
		expect(roomTapAt(page.tiles, tileRect(4)[0] + 20, tileRect(4)[1] + 20)).to.deep.equal({
			kind: 'tile',
			slot: 4,
			part: 'body',
		});
		expect(roomTapAt(page.tiles, tileRect(5)[0] + 20, tileRect(5)[1] + 20)).to.equal(undefined);
		expect(roomTileMessage(4, page.tiles[0])).to.match(/^rm~t~4~/);
	});
});

describe('roomHasFunction', () => {
	it('needs a light, tiles or something the room page shows', () => {
		const room: RoomConfig = { id: 'a', name: 'A', rects: [] };
		expect(roomHasFunction(room)).to.equal(false);
		expect(roomHasFunction({ ...room, tempId: 'x.y' })).to.equal(false);
		expect(roomHasFunction({ ...room, stateId: 'x.y' })).to.equal(true);
		expect(roomHasFunction({ ...room, windowIds: ['x.y'] })).to.equal(true);
		expect(roomHasFunction({ ...room, tiles: [{ type: 'value', id: 'x.y' }] })).to.equal(true);
	});

	it('forgets the settings of the old type when a tile changes its type', () => {
		const tile: RoomConfigTile = {
			type: 'light',
			slot: 2,
			name: 'DECKE',
			icon: 'lamp',
			ids: ['a.0.b'],
			dimId: 'a.0.c',
			dimMax: 255,
		};
		expect(tileHasSettings(tile)).to.equal(true);
		const changed = JSON.parse(JSON.stringify({ ...tile, ...withoutTypeSettings('shutter') }));
		expect(changed).to.deep.equal({ type: 'shutter', slot: 2, name: 'DECKE', icon: 'lamp' });
		expect(tileHasSettings(changed)).to.equal(false);
		expect(tileHasSettings({ type: 'light', ids: [], name: 'DECKE' })).to.equal(false);
	});

	it('leaves a new light without datapoint empty, also after saving', () => {
		const room = {
			...ROOM,
			stateId: 'raum.licht',
			tiles: [{ type: 'light' as const, slot: 0, ...emptyIds('light') }],
		};
		expect(tilesOf(room)[0].ids).to.deep.equal([]);
		expect(tilesOf(parseRooms(JSON.stringify([room])).rooms[0])[0].ids).to.deep.equal([]);
		expect(tilesOf({ ...room, tiles: [{ type: 'light' }] })[0].ids).to.deep.equal(['raum.licht']);
		expect(withoutTypeSettings('light').ids).to.deep.equal([]);
		expect(withoutTypeSettings('value').ids).to.equal(undefined);
	});

	it('lets go of a button after true, not after other values and scenes', () => {
		const release = (id: string, writeValue?: string): unknown => buttonRelease({ type: 'button', id, writeValue });
		expect(release('a.saugen')).to.deep.equal([{ id: 'a.saugen', value: false }]);
		expect(release('a.saugen', 'true')).to.deep.equal([{ id: 'a.saugen', value: false }]);
		expect(release('a.saugen', 'false')).to.deep.equal([]);
		expect(release('a.sender', 'Radio Bob')).to.deep.equal([]);
		expect(release('scene.0.abend')).to.deep.equal([]);
		expect(buttonRelease({ type: 'switch', id: 'a.b' })).to.deep.equal([]);
	});

	it('writes the same value with every tap on a button', () => {
		const tile = { type: 'button' as const, id: 'a.saugen' };
		expect(tileWrites(tile, 'body', () => true)).to.deep.equal([{ id: 'a.saugen', value: true }]);
		expect(tileWrites({ ...tile, writeValue: 'false' }, 'body', () => true)[0].value).to.equal(false);
		expect(tileWrites({ ...tile, writeValue: '3' }, 'body', () => 1)[0].value).to.equal(3);
		expect(tileWrites({ ...tile, writeValue: '3' }, 'body', () => 'x')[0].value).to.equal('3');
		expect(tileWrites({ ...tile, writeValue: 'Radio Bob' }, 'body', () => null)[0].value).to.equal('Radio Bob');
		expect(tileWrites({ type: 'button' }, 'body', () => null)).to.deep.equal([]);
		expect(buildTile(tile, () => true)).to.include({ big: 'TIPPEN', active: false });
		expect(
			buildTile(
				tile,
				() => false,
				() => 'OK',
			),
		).to.include({ big: 'OK', active: true });
	});
});
