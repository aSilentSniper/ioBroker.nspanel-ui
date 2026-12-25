import { expect } from 'chai';
import {
	DEFAULT_ROOMS,
	floorNameProblem,
	floorPageOf,
	titleWithTurn,
	withFloorPage,
	floorNames,
	floorOf,
	floorplanMessages,
	headerMessage,
	hitTest,
	nameFits,
	parseRooms,
	roomLabel,
	roomTempText,
	ROOM_ON_FILL,
	roomOnFill,
	seamBridges,
	tabAt,
	titleFits,
} from './floorplan';

describe('floorplan', () => {
	it('gives the title the space the floor tabs leave', () => {
		expect(titleFits('A'.repeat(30), 1)).to.equal(true);
		expect(titleFits('A'.repeat(30), 3)).to.equal(false);
		expect(titleFits('A'.repeat(20), 3)).to.equal(true);
		expect(titleFits('A'.repeat(45), 1)).to.equal(false);
	});

	it('knows when a name does not fit where it is written', () => {
		expect(nameFits([[0, 0, 200, 80]], 'Kinderzimmer', false)).to.equal(true);
		expect(nameFits([[0, 0, 80, 80]], 'Kinderzimmer', false)).to.equal(false);
		// the wide strip takes the name when the temperature fits nowhere
		const lshape: [number, number, number, number][] = [
			[0, 0, 60, 60],
			[60, 40, 200, 20],
		];
		expect(nameFits(lshape, 'Kinderzimmer', true)).to.equal(true);
	});

	it('draws a room without function as an outline and tells the panel to mute the text', () => {
		const messages = floorplanMessages([
			{
				name: 'Bad',
				rects: [
					[0, 0, 100, 100],
					[100, 0, 50, 100],
				],
				floor: '',
				active: false,
				temp: '',
				window: false,
				opens: 'light',
				dim: true,
			},
		]);
		expect(messages[1]).to.equal('fp~r~0~0~100~100~2178~6372~Bad~~0~0~~~1');
		expect(messages[2]).to.equal('fp~r~100~0~50~100~2178~6372~~~0~0~~~1');
	});

	describe('text of a room', () => {
		const FLUR: [number, number, number, number][] = [
			[268, 116, 176, 36],
			[168, 72, 100, 80],
		];

		it('goes where name and temperature fit, not into the wider strip', () => {
			expect(roomLabel(FLUR, 'Flur', true)).to.deep.equal({ index: 1, temp: 'large' });
		});

		it('goes into the largest rectangle without a temperature', () => {
			expect(roomLabel([FLUR[0], [0, 0, 300, 40]], 'Flur', false).index).to.equal(1);
		});

		it('prefers the rectangle the name fits into over a larger narrow one', () => {
			const rects: [number, number, number, number][] = [
				[0, 0, 60, 200],
				[60, 0, 180, 40],
			];
			expect(roomLabel(rects, 'Kinderzimmer', false).index).to.equal(1);
		});

		it('keeps the first rectangle between equals and drops a temperature that fits nowhere', () => {
			const rects: [number, number, number, number][] = [
				[0, 0, 100, 40],
				[100, 0, 100, 40],
			];
			expect(roomLabel(rects, 'Bad', true)).to.deep.equal({ index: 0, temp: 'none' });
		});

		it('makes the temperature smaller in low tiles and puts it beside the name in very low ones', () => {
			expect(roomLabel([[0, 0, 168, 60]], 'Kinderzimmer', true).temp).to.equal('small');
			expect(roomLabel([[4, 96, 160, 56]], 'Kinderzimmer', true).temp).to.equal('small');
			expect(roomLabel([[4, 96, 160, 55]], 'Kinderzimmer', true).temp).to.equal('none');
			expect(roomLabel([[0, 0, 240, 40]], 'Kinderzimmer', true).temp).to.equal('beside');
			expect(roomLabel([[0, 0, 168, 40]], 'Kinderzimmer', true).temp).to.equal('none');
			const room = {
				name: 'Kind',
				floor: '',
				active: false,
				temp: '21,5°',
				window: false,
				opens: 'room' as const,
			};
			const low = floorplanMessages([{ ...room, rects: [[0, 100, 168, 60]] }]);
			expect(low[1]).to.match(/~Kind~~0~0~$/);
			expect(low[2]).to.match(/^dr~t~28~196~152~24~\d+~6372~6~0~21,5°$/);
			const flat = floorplanMessages([{ ...room, rects: [[0, 100, 240, 40]] }]);
			expect(flat[2]).to.match(/^dr~t~174~170~64~24~\d+~6372~6~2~21,5°$/);
			expect(floorplanMessages([{ ...room, temp: '', rects: [[0, 100, 168, 60]] }]).join()).not.to.contain(
				'dr~t',
			);
		});

		it('writes the temperature of a datapoint', () => {
			expect(roomTempText(21.46)).to.equal('21,5°');
			expect(roomTempText('7')).to.equal('7,0°');
			expect([null, undefined, '', 'warm', true].map(roomTempText).join('')).to.equal('');
		});

		it('sends the rectangle with the text first', () => {
			const messages = floorplanMessages([
				{
					name: 'Flur',
					rects: FLUR,
					floor: '',
					active: false,
					temp: '21,5°',
					window: true,
					opens: 'light',
				},
			]);
			expect(messages[1]).to.equal('fp~r~168~72~100~80~6372~8518~Flur~21,5°~0~1~');
			expect(messages[2]).to.equal('fp~r~268~116~172~36~6372~8518~~~0~0~');
		});
	});

	it('keeps the fill of the design and darkens other accent colors', () => {
		expect(roomOnFill('#FF6B2C')).to.equal(ROOM_ON_FILL);
		expect(roomOnFill('#00FF00')).to.equal('#0C4111');
	});

	it('draws lit rooms in the accent color', () => {
		const room = {
			name: 'A',
			rects: [[0, 0, 100, 100]] as [number, number, number, number][],
			floor: '',
			active: true,
			temp: '',
			window: false,
			opens: 'light' as const,
		};
		expect(floorplanMessages([room], '#00FF00')[1]).to.contain('~2016~');
	});

	it('uses the default plan for empty settings', () => {
		expect(parseRooms('  ').rooms).to.equal(DEFAULT_ROOMS);
	});

	it('keeps the page a screen tile opens', () => {
		const json = '[{"name":"A","rects":[[0,0,10,10]],"tiles":[{"type":"screen","pageId":"kino"}]}]';
		expect(parseRooms(json).rooms[0].tiles?.[0]).to.deep.equal({ type: 'screen', pageId: 'kino' });
	});

	it('keeps every setting of a tile', () => {
		const tile = {
			type: 'light',
			slot: 2,
			id: 'a',
			ids: ['b'],
			powerId: 'c',
			name: 'N',
			unit: 'W',
			sub: 'S',
			decimals: 1,
			pageId: 'p',
			invert: true,
			dimId: 'd',
			dimMax: 254,
			ctId: 'e',
			ctMin: 2700,
			ctMax: 6500,
			colorId: 'f',
			colorMode: 'rgb',
			setId: 'g',
			stopId: 'h',
			tiltId: 'i',
			speedId: 'j',
			speeds: 4,
			speedPercent: true,
			options: [{ value: '1', label: 'EINS' }],
			minutes: 5,
			openId: 'k',
			pin: true,
			icon: 'lightbulb',
			iconOn: 'fan',
		};
		const json = JSON.stringify([{ name: 'A', rects: [[0, 0, 10, 10]], tiles: [tile] }]);
		expect(parseRooms(json).rooms[0].tiles?.[0]).to.deep.equal(tile);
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
		expect(floorNames(['OG', 'OG', 'DG'], [])).to.deep.equal(['OG', 'DG']);
		expect(floorOf({}, ['EG', 'OG'])).to.equal('EG');
		expect(floorOf({ floor: 'OG' }, ['EG', 'OG'])).to.equal('OG');
		expect(floorOf({ floor: 'XX' }, ['EG', 'OG'])).to.equal('EG');
	});

	it('builds the header and finds its tabs', () => {
		expect(headerMessage('HAUS', ['EG', 'OG', 'DG', 'X'], 1)).to.equal('fp~hdr~HAUS~EG|OG|DG~1');
		expect(tabAt(330, 30, 2)).to.equal(0);
		expect(tabAt(380, 30, 2)).to.equal(1);
		expect(tabAt(380, 30, 1)).to.equal(0);
		expect(tabAt(330, 30, 1)).to.equal(-1);
		expect(tabAt(270, 30, 3)).to.equal(0);
		expect(tabAt(380, 30, 3)).to.equal(2);
		expect(tabAt(330, 60, 2)).to.equal(-1);
		expect(tabAt(200, 30, 2)).to.equal(-1);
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

	it('keeps the tile pages of the floors', () => {
		expect(floorPageOf(undefined, 'EG')).to.equal(undefined);
		expect(floorPageOf({}, 'constructor')).to.equal(undefined);
		const pages = withFloorPage(undefined, ['EG', 'OG'], 'EG', 'k');
		expect(pages).to.deep.equal({ EG: 'k' });
		// renamed, then deleted
		expect(withFloorPage(pages, ['KG', 'OG'], 'KG', 'k')).to.deep.equal({ KG: 'k' });
		expect(withFloorPage(pages, ['OG'], 'EG', undefined)).to.deep.equal({});
		expect(titleWithTurn('HAUS', 2, '1/2')).to.equal('HAUS 1/2');
		expect(titleWithTurn('EIN SEHR LANGER TITEL VOM HAUS', 3, '1/2')).to.match(/^EIN .* 1\/2$/);
	});

	it('accepts only floor names that keep the floors apart', () => {
		const floors = ['EG', 'OG'];
		expect(floorNameProblem('KG', floors, 'EG')).to.equal(undefined);
		expect(floorNameProblem(' EG ', floors, 'EG')).to.equal(undefined);
		expect(floorNameProblem('', floors, 'EG')).to.equal('Bitte einen Namen eingeben.');
		expect(floorNameProblem('   ', floors, 'EG')).to.equal('Bitte einen Namen eingeben.');
		expect(floorNameProblem('OG', floors, 'EG')).to.equal('Diese Etage gibt es schon.');
	});
});
