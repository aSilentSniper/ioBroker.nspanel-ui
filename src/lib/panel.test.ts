import { expect } from 'chai';
import type { RoomView } from './floorplan';
import type { PageTile as RoomPageTile } from './roompage';
import { Panel, type MenuEntry, type PageView } from './panel';
import type { WeatherView } from './weather';

const ROOMS: RoomView[] = [
	{
		name: 'WOHNEN',
		rects: [[8, 8, 200, 130]],
		floor: 'EG',
		active: true,
		temp: '21,5°',
		window: false,
		opens: 'light',
	},
	{
		name: 'L',
		rects: [
			[0, 150, 50, 50],
			[50, 170, 50, 30],
		],
		floor: 'EG',
		active: false,
		temp: '',
		window: true,
		opens: 'light',
	},
	{
		name: 'SCHLAFEN',
		rects: [[8, 8, 200, 130]],
		floor: 'OG',
		active: false,
		temp: '',
		window: false,
		opens: 'light',
	},
];

const menuEntry = (id: string, name: string, info: Partial<MenuEntry['page']> = {}): MenuEntry => ({
	id,
	page: { name, symbol: 'delete', status: '', attention: 'none', mark: 'chevron-right', ...info },
});

const WEATHER: WeatherView = {
	symbol: 2,
	temp: '7°',
	text: 'Teils bewölkt',
	feels: 'Gefühlt 5°',
	wind: '',
	days: [{ label: 'HEUTE', symbol: 5, range: '9° / 3°' }],
};

function setup(
	extra: {
		dimSaver?: number;
		dimActive?: number;
		nightWake?: number;
		nightDim?: number;
		nightLightFirst?: boolean;
		accent?: string;
		startPage?: string;
		getPage?: (id: string) => PageView | undefined;
		getMenu?: () => MenuEntry[];
		isProtected?: (id: string) => boolean;
		checkPin?: (pin: string) => boolean;
		pinSet?: () => boolean;
		longPressPage?: string;
		onHello?: (tft: string, model: string) => void;
		getDecoration?: () => { scene: string[]; line?: string } | undefined;
		onFireworksDone?: () => void;
		fireworksAtNight?: boolean;
	} = {},
): {
	panel: Panel;
	sent: string[][];
	roomTaps: number[];
	activity: () => number;
} {
	const sent: string[][] = [];
	const roomTaps: number[] = [];
	let activity = 0;
	const panel = new Panel({
		topic: 'nspanel_dev',
		publish: (_topic, payload) => {
			sent.push((JSON.parse(payload) as { m: string[] }).m);
			return Promise.resolve();
		},
		getRooms: () => ROOMS,
		getWeather: () => WEATHER,
		onRoomTap: index => roomTaps.push(index),
		onActivity: () => activity++,
		floors: ['EG', 'OG'],
		sendGap: 0,
		...extra,
	});
	return { panel, sent, roomTaps, activity: () => activity };
}

const result = (text: string): string => JSON.stringify({ NspRecv: text });

describe('Panel', () => {
	it('subscribes to RESULT and LWT', () => {
		expect(setup().panel.subscriptions).to.deep.equal(['tele/nspanel_dev/RESULT', 'tele/nspanel_dev/LWT']);
	});

	it('answers hello with theme, brightness, time and the floor plan', async () => {
		const { panel, sent } = setup();
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('hello~0.1.0~0.1~eu~480~320'));
		expect(sent).to.have.length(1);
		const m = sent[0];
		expect(m[0]).to.equal('theme~64325~4226');
		expect(m[1]).to.equal('dim~100');
		expect(m[2]).to.match(/^time~\d\d:\d\d~/);
		expect(m[3]).to.equal('pg~fp~HAUS~~p2');
		expect(m[4]).to.equal('fp~hdr~HAUS~EG|OG~0');
		expect(m[5]).to.equal('fp~clr');
		// the corners of boxes reach one pixel beyond what the panel clears
		expect(m.splice(6, 2)).to.deep.equal(['dr~f~460~64~2~242~2178', 'dr~f~20~304~442~2~2178']);
		expect(m[6]).to.equal('fp~r~8~8~200~130~14658~64325~WOHNEN~21,5°~1~0~');
		expect(m[7]).to.equal('fp~r~0~150~50~50~6372~8518~L~~0~1~');
		expect(m[8]).to.equal('fp~r~50~170~50~30~6372~8518~~~0~0~');
		expect(m[9]).to.equal('fp~b~48~172~4~26~6372');
		expect(m[10]).to.equal('fp~done');
		expect(m).to.have.length(11);
	});

	it('resends the page when the panel comes online', async () => {
		const { panel, sent } = setup();
		await panel.handleMqtt('tele/nspanel_dev/LWT', 'Offline');
		expect(sent).to.have.length(0);
		await panel.handleMqtt('tele/nspanel_dev/LWT', 'Online');
		expect(sent).to.have.length(1);
	});

	it('ignores other panels and raw messages', async () => {
		const { panel, sent, roomTaps } = setup();
		await panel.handleMqtt('tele/anderes/RESULT', result('xy~p2~10~10'));
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRaw":"88"}');
		expect(roomTaps).to.deep.equal([]);
		expect(sent).to.have.length(0);
	});

	it('survives publish errors', async () => {
		const panel = new Panel({
			topic: 'x',
			publish: () => Promise.reject(new Error('offline')),
			getRooms: () => ROOMS,
			onRoomTap: () => undefined,
		});
		await panel.sendPage();
	});

	it('maps taps to rooms, also L-shaped ones', async () => {
		const { panel, roomTaps } = setup();
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~14~10'));
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~70~180'));
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~300~230'));
		expect(roomTaps).to.deep.equal([0, 1]);
		expect(panel.currentPage).to.equal('plan');
	});

	it('redraws only the rooms of the shown floor', async () => {
		const { panel, sent } = setup();
		await panel.sendRooms();
		expect(sent).to.have.length(1);
		expect(sent[0].filter(m => m.startsWith('fp~r~'))).to.have.length(3);
	});

	it('switches floors with the header tabs and taps rooms of the shown floor only', async () => {
		const { panel, sent, roomTaps } = setup();
		// second tab: x 180..224 on the screen, y 16..48 -> relative to the drawing area (16, 64)
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~360~-32'));
		expect(sent).to.have.length(1);
		expect(sent[0]).to.contain('fp~hdr~HAUS~EG|OG~1');
		expect(sent[0].filter(m => m.startsWith('fp~r~'))).to.have.length(1);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~14~10'));
		expect(roomTaps).to.deep.equal([2]);
		// tapping the active tab again changes nothing
		sent.length = 0;
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~360~-32'));
		expect(sent).to.have.length(0);
	});

	it('shows the screensaver with weather and returns on wake', async () => {
		const { panel, sent, activity } = setup({ dimSaver: 15, dimActive: 90 });
		await panel.showSaver();
		expect(panel.currentPage).to.equal('saver');
		const m = sent[0];
		expect(m[1]).to.equal('dim~15');
		expect(m[2]).to.equal('pg~saver~~~p3');
		expect(m[3]).to.match(/^time~/);
		expect(m[4]).to.equal('wx~2~7°~Teils bewölkt~Gefühlt 5°~');
		expect(m[5]).to.equal('fc~0~HEUTE~5~9° / 3°');
		// no floor plan traffic or taps while the saver is on
		sent.length = 0;
		await panel.sendRooms();
		await panel.sendWeather();
		expect(sent).to.have.length(1);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('wake'));
		expect(panel.currentPage).to.equal('plan');
		expect(sent[1][1]).to.equal('dim~90');
		expect(sent[1]).to.contain('fp~clr');
		expect(activity()).to.equal(1);
	});

	it('ends the screensaver with any touch without tapping a room', async () => {
		const { panel, sent, roomTaps } = setup();
		await panel.showSaver();
		sent.length = 0;
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p3~10~10'));
		expect(panel.currentPage).to.equal('plan');
		expect(roomTaps).to.deep.equal([]);
		expect(sent[0]).to.contain('pg~fp~HAUS~~p2');
	});
});

describe('Panel room page', () => {
	it('opens the room page on a tap and goes back with the arrow', async () => {
		const sent: string[] = [];
		const taps: string[] = [];
		const panel = new Panel({
			topic: 'p',
			publish: (_topic, payload) => {
				sent.push(payload);
				return Promise.resolve();
			},
			getRooms: () => [{ ...ROOMS[0], opens: 'room' as const }],
			onRoomTap: () => taps.push('toggle'),
			getRoomPage: () => ({
				title: 'WOHNEN',
				chip: '',
				tiles: [
					{
						type: 'light',
						slot: 0,
						label: 'LICHT',
						big: 'AUS',
						sub: '',
						active: false,
						role: 'text',
						buttons: 0,
					},
				],
			}),
			onTileTap: (_room, slot, part) => taps.push(`tile${slot}${part}`),
		});
		const result = (text: string): string => JSON.stringify({ NspRecv: text });
		await panel.handleMqtt('tele/p/RESULT', result('xy~p2~50~50'));
		expect(panel.currentPage).to.equal('room');
		expect(sent[sent.length - 1]).to.contain('rm~hdr~WOHNEN');
		expect(sent[sent.length - 1]).to.contain('rm~t~0~0~LICHT');
		// tile 0 spans x 16..160, y 64..180 on the screen = 0..144, 0..116 relative to the drawing area + offset
		await panel.handleMqtt('tele/p/RESULT', result('xy~p4~60~60'));
		expect(taps).to.deep.equal(['tile0body']);
		await panel.handleMqtt('tele/p/RESULT', result('xy~p4~-6~-40'));
		expect(panel.currentPage).to.equal('plan');
		expect(taps).to.have.length(1);
	});

	describe('menu and own pages', () => {
		const own = (): { panel: Panel; sent: string[][]; actions: string[] } => {
			const { panel, sent } = setup();
			const actions: string[] = [];
			const withMenu = new Panel({
				topic: 'nspanel_dev',
				publish: (_topic, payload) => {
					sent.push((JSON.parse(payload) as { m: string[] }).m);
					return Promise.resolve();
				},
				getRooms: () => ROOMS,
				onRoomTap: () => undefined,
				getMenu: () => [menuEntry('muell', 'Müll', { status: 'morgen: Bio', attention: 'accent' })],
				getPage: id =>
					id === 'muell'
						? { kind: 'trash', page: { title: 'MÜLLABFUHR', date: 'Di 27.10.', rows: [] } }
						: undefined,
				onPageAction: (id, action) => actions.push(`${id}:${action.kind}`),
				floors: ['EG'],
			});
			void panel;
			return { panel: withMenu, sent, actions };
		};

		it('opens the menu from the header and an own page from the menu', async () => {
			const { panel, sent } = own();
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~420~-30'));
			expect(panel.currentPage).to.equal('menu');
			expect(sent[0]).to.include('rm~hdr~SEITEN~');
			// the same tile as on a room page, in the accent color because it wants attention
			expect(sent[0]).to.include('rm~t~0~1~~~~text~0~S');
			expect(sent[0].some(message => /^dr~t~.*~MÜLL$/.test(message))).to.equal(true);
			expect(sent[0].some(message => /^dr~t~.*~morgen: Bio$/.test(message))).to.equal(true);
			sent.length = 0;
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~20~20'));
			expect(panel.currentPage).to.equal('page');
			expect(panel.shownPage).to.equal('muell');
			expect(sent[0]).to.include('rm~hdr~MÜLLABFUHR~Di 27.10.');
			expect(sent[0]).to.include('ls~e~Keine Termine gefunden');
		});

		it('turns a menu tile red for an alarm without drawing the others again', async () => {
			let attention: 'none' | 'alarm' = 'none';
			const { panel, sent } = setup({
				startPage: 'menu',
				getMenu: () => [menuEntry('a', 'Alarm', { attention }), menuEntry('b', 'Bad', { mark: 'lock' })],
			});
			await panel.sendPage();
			sent.length = 0;
			attention = 'alarm';
			await panel.sendOwnPage();
			const messages = sent.flat();
			expect(messages.filter(message => message.startsWith('rm~'))).to.deep.equal(['rm~t~0~0~~~~text~0~S']);
			expect(messages[1]).to.match(/^dr~b~20~64~/);
		});

		it('redraws only what changed on a tile page (no flicker)', async () => {
			const sent: string[][] = [];
			let value = '1.284';
			const tile = (slot: number, big: string): RoomPageTile => ({
				type: 'value',
				slot,
				label: 'WERT',
				big,
				sub: '',
				active: false,
				role: 'text',
				buttons: 0,
			});
			const panel = new Panel({
				topic: 'nspanel_dev',
				publish: (_topic, payload) => {
					sent.push((JSON.parse(payload) as { m: string[] }).m);
					return Promise.resolve();
				},
				getRooms: () => ROOMS,
				onRoomTap: () => undefined,
				getMenu: () => [menuEntry('e', 'Energie')],
				getPage: () => ({
					kind: 'tiles',
					page: { title: 'ENERGIE', chip: '', tiles: [tile(0, value), tile(1, '5')] },
				}),
				floors: ['EG'],
			});
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~420~-30'));
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~20~20'));
			expect(panel.currentPage).to.equal('page');
			sent.length = 0;
			await panel.sendOwnPage();
			expect(sent).to.have.length(0);
			value = '1.300';
			await panel.sendOwnPage();
			expect(sent).to.have.length(1);
			expect(sent[0]).to.have.length(1);
			expect(sent[0][0]).to.include('1.300');
		});

		it('turns the menu pages with the chip and by swiping', async () => {
			const sent: string[][] = [];
			const entries = Array.from({ length: 8 }, (_, i) => menuEntry(`s${i}`, `Seite ${i}`));
			const panel = new Panel({
				topic: 'nspanel_dev',
				publish: (_topic, payload) => {
					sent.push((JSON.parse(payload) as { m: string[] }).m);
					return Promise.resolve();
				},
				getRooms: () => ROOMS,
				onRoomTap: () => undefined,
				getMenu: () => entries,
				floors: ['EG'],
			});
			// a page can take several messages: everything since the last touch
			const shows = (name: string): boolean => sent.flat().some(line => line.includes(name));
			const touch = async (command: string): Promise<void> => {
				sent.length = 0;
				await panel.handleMqtt('tele/nspanel_dev/RESULT', result(command));
			};
			await touch('xy~p2~420~-30');
			expect(sent.flat()).to.include('rm~hdr~SEITEN~1/2');
			expect(shows('SEITE 0')).to.equal(true);
			// the chip turns the page
			await touch('xy~p4~330~-40');
			expect(sent.flat()).to.include('rm~hdr~SEITEN~2/2');
			expect(shows('SEITE 6')).to.equal(true);
			// a swipe to the right goes back, it is no tap on a tile
			await touch('xy~p4~60~60~200~70');
			expect(panel.currentPage).to.equal('menu');
			expect(sent.flat()).to.include('rm~hdr~SEITEN~1/2');
			// a short move stays a tap
			await touch('xy~p4~60~60~80~62');
			expect(panel.currentPage).to.equal('menu');
		});

		it('turns the pages of a room with many tiles and comes back to the same one', async () => {
			const sent: string[][] = [];
			const taps: number[] = [];
			let value = '1';
			const tile = (slot: number): RoomPageTile => ({
				type: 'value',
				slot,
				label: `T${slot}`,
				big: value,
				sub: '',
				active: false,
				role: 'text',
				buttons: 0,
			});
			const slots = [0, 5, 6, 8, 18];
			const panel = new Panel({
				topic: 'nspanel_dev',
				publish: (_topic, payload) => {
					sent.push((JSON.parse(payload) as { m: string[] }).m);
					return Promise.resolve();
				},
				getRooms: () => ROOMS.map(room => ({ ...room, opens: 'room' as const })),
				onRoomTap: () => undefined,
				getRoomPage: () => ({ title: 'WOHNZIMMER', chip: '21,4°  48 %', tiles: slots.map(tile) }),
				getPage: () => ({ kind: 'tiles', page: { title: 'ANDERE', chip: '', tiles: [tile(0)] } }),
				onTileTap: (_room, slot) => taps.push(slot),
				floors: ['EG'],
			});
			const shows = (text: string): boolean => sent.flat().some(line => line.includes(text));
			const touch = async (command: string): Promise<void> => {
				sent.length = 0;
				await panel.handleMqtt('tele/nspanel_dev/RESULT', result(command));
			};
			const [x, y] = ROOMS[0].rects[0];
			await touch(`xy~p2~${x + 5}~${y + 5}`);
			expect(panel.currentPage).to.equal('room');
			// the empty third page is left out
			expect(shows('1/3')).to.equal(true);
			expect(shows('~T5~')).to.equal(true);
			expect(shows('~T6~')).to.equal(false);
			// swiping turns, it is no tap on a tile
			await touch('xy~p4~300~100~100~105');
			expect(shows('2/3')).to.equal(true);
			expect(shows('rm~t~2~0~T8~')).to.equal(true);
			expect(taps).to.deep.equal([]);
			// a tap reports the place across all pages
			await touch('xy~p4~20~20');
			expect(taps).to.deep.equal([6]);
			// only the changed tiles are sent, no new screen
			sent.length = 0;
			value = '2';
			await panel.sendRoomPage();
			expect(sent.flat().every(line => line.startsWith('rm~t~'))).to.equal(true);
			expect(sent.flat()).to.have.length(2);
			// a page opened from a tile leads back to the same tiles
			await panel.showPage('x');
			expect(panel.currentPage).to.equal('page');
			await touch('xy~p4~-10~-10');
			expect(shows('2/3')).to.equal(true);
			// the button at the top right goes on, round and round
			await touch('xy~p4~400~-40');
			expect(shows('3/3')).to.equal(true);
			await touch('xy~p4~400~-40');
			expect(shows('1/3')).to.equal(true);
			await touch('xy~p4~100~100~300~105');
			expect(shows('3/3')).to.equal(true);
		});

		it('shows a tile page instead of the plan of a floor', async () => {
			const sent: string[][] = [];
			const actions: unknown[] = [];
			let count = 8;
			let locked = false;
			let value = '1';
			const tiles = (): RoomPageTile[] =>
				Array.from({ length: count }, (_, slot) => ({
					type: 'value',
					slot,
					label: `T${slot}`,
					big: value,
					sub: '',
					active: false,
					role: 'text',
					buttons: 0,
				}));
			const panel = new Panel({
				topic: 'nspanel_dev',
				publish: (_topic, payload) => {
					sent.push((JSON.parse(payload) as { m: string[] }).m);
					return Promise.resolve();
				},
				getRooms: () => ROOMS,
				onRoomTap: () => undefined,
				getPage: id =>
					id === 'k' ? { kind: 'tiles', page: { title: 'K', chip: '', tiles: tiles() } } : undefined,
				isProtected: () => locked,
				onPageAction: (id, action) => actions.push([id, action]),
				floors: ['EG', 'OG'],
				floorPages: { EG: 'k', OG: 'weg' },
			});
			const last = (): string[] => sent.flat();
			const touch = async (command: string): Promise<void> => {
				sent.length = 0;
				await panel.handleMqtt('tele/nspanel_dev/RESULT', result(command));
			};
			await panel.sendPage();
			expect(last()).to.include('fp~hdr~HAUS 1/2~EG|OG~0');
			expect(last()).to.include('fp~clr');
			expect(last().some(line => line.startsWith('rm~t~0~0~T0~'))).to.equal(true);
			expect(last().some(line => line.startsWith('fp~r~'))).to.equal(false);
			// the first tile lies where the plan begins
			await touch('xy~p2~20~20');
			expect(actions).to.deep.equal([['k', { kind: 'tile', slot: 0, part: 'body' }]]);
			// swiping and a tap on the title turn the tiles
			await touch('xy~p2~300~100~100~105');
			expect(last()).to.include('fp~hdr~HAUS 2/2~EG|OG~0');
			expect(last().some(line => line.includes('~T7~'))).to.equal(true);
			await touch('xy~p2~20~-40');
			expect(last()).to.include('fp~hdr~HAUS 1/2~EG|OG~0');
			expect(actions).to.have.length(1);
			// a value only sends its tiles
			sent.length = 0;
			value = '2';
			await panel.sendRooms();
			expect(last()).to.have.length(6);
			expect(last().every(line => line.startsWith('rm~t~'))).to.equal(true);
			// fewer pages: the header changes too
			sent.length = 0;
			count = 2;
			await panel.sendRooms();
			expect(last()).to.include('fp~hdr~HAUS~EG|OG~0');
			// a page that is protected leaves the plan
			locked = true;
			sent.length = 0;
			await panel.sendPage();
			expect(last().some(line => line.startsWith('fp~r~'))).to.equal(true);
		});

		it('goes back to the menu, then to the floor plan', async () => {
			const { panel } = own();
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~420~-30'));
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~20~20'));
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~-10~-10'));
			expect(panel.currentPage).to.equal('menu');
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~-10~-10'));
			expect(panel.currentPage).to.equal('plan');
		});
	});
});

describe('Panel floor plan updates', () => {
	it('redraws only the room that changed', async () => {
		const sent: string[][] = [];
		const rooms: RoomView[] = ROOMS.filter(room => room.floor === 'EG').map(room => ({ ...room }));
		const panel = new Panel({
			topic: 'nspanel_dev',
			publish: (_topic, payload) => {
				sent.push((JSON.parse(payload) as { m: string[] }).m);
				return Promise.resolve();
			},
			getRooms: () => rooms,
			onRoomTap: () => undefined,
			floors: ['EG'],
		});
		await panel.sendPage();
		sent.length = 0;
		await panel.sendRooms();
		expect(sent).to.have.length(0);
		rooms[0] = { ...rooms[0], active: false };
		await panel.sendRooms();
		expect(sent).to.have.length(1);
		expect(sent[0].some(message => message.startsWith('fp~r~8~8~'))).to.equal(true);
		expect(sent[0].some(message => message.startsWith('fp~r~0~150~'))).to.equal(false);
		expect(sent[0]).to.not.include('fp~clr');
	});
});

describe('Panel tiles of a floor', () => {
	const floor = (): { panel: Panel; sent: string[][]; show: (status: string) => void } => {
		const sent: string[][] = [];
		let status = 'Lädt 7.1 kW';
		const tile = (slot: number, text: string): RoomPageTile => ({
			type: 'page',
			slot,
			label: '',
			big: '',
			sub: '',
			active: false,
			role: 'text',
			buttons: 0,
			page: { name: `T${slot}`, symbol: '', status: text, attention: 'none' },
		});
		const panel = new Panel({
			topic: 'nspanel_dev',
			publish: (_topic, payload) => {
				sent.push((JSON.parse(payload) as { m: string[] }).m);
				return Promise.resolve();
			},
			getRooms: () => ROOMS,
			onRoomTap: () => undefined,
			getPage: () => ({
				kind: 'tiles',
				page: { title: 'K', chip: '', tiles: [tile(0, status), tile(1, 'zu')] },
			}),
			floors: ['EG'],
			floorPages: { EG: 'k' },
			sendGap: 0,
		});
		return { panel, sent, show: text => (status = text) };
	};
	const clears = (sent: string[][]): number => sent.flat().filter(message => message === 'fp~clr').length;

	it('sends only the tile when its status takes another line', async () => {
		const { panel, sent, show } = floor();
		await panel.sendPage();
		const before = sent.flat().filter(message => message.startsWith('dr~t~')).length;
		sent.length = 0;
		show('Fahrzeug angeschlossen, lädt mit 7.1 kW');
		await panel.sendRooms();
		expect(clears(sent)).to.equal(0);
		expect(sent.flat().filter(message => message.startsWith('rm~t~'))).to.have.length(1);
		expect(sent.flat()[0]).to.match(/^rm~t~0~/);
		// the longer status really has more lines, otherwise this would test nothing
		const after = sent.flat().filter(message => message.startsWith('dr~t~')).length;
		sent.length = 0;
		show('Lädt 7.1 kW');
		await panel.sendRooms();
		expect(sent.flat().filter(message => message.startsWith('dr~t~')).length).to.equal(after - 1);
		expect(clears(sent)).to.equal(0);
		expect(before).to.be.greaterThan(after - 1);
	});

	it('does not draw everything again when a value changes while the page is sent', async () => {
		const { panel, sent, show } = floor();
		const sending = panel.sendPage();
		show('Lädt 7.0 kW');
		await panel.sendRooms();
		await sending;
		expect(clears(sent)).to.equal(1);
		expect(sent.flat().some(message => message.includes('7.0 kW'))).to.equal(true);
	});
});

describe('Panel night', () => {
	it('stays on a little if the settings say so', async () => {
		const { panel, sent } = setup({ nightDim: 1 });
		await panel.setNight(true);
		expect(sent[0]).to.include('dim~1');
		await panel.setNight(false);
		expect(sent[1]).to.include('dim~8');
	});

	it('shows the screensaver with the backlight off', async () => {
		const { panel, sent } = setup({ dimSaver: 20 });
		await panel.setNight(true);
		expect(panel.isNight).to.equal(true);
		expect(panel.currentPage).to.equal('saver');
		expect(sent[0]).to.include('dim~0');
	});

	it('is woken by a touch when a wake time is set', async () => {
		const { panel, sent } = setup({ dimActive: 80, nightWake: 20 });
		await panel.setNight(true);
		sent.length = 0;
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p3~10~10'));
		expect(panel.currentPage).to.equal('plan');
		expect(sent[0]).to.include('dim~80');
	});

	it('the first tap only lights up the screensaver when the settings say so', async () => {
		const { panel, sent } = setup({ dimActive: 80, nightWake: 20, nightDim: 1, nightLightFirst: true });
		const tap = (): Promise<void> => panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p3~10~10'));
		await panel.setNight(true);
		sent.length = 0;
		await tap();
		expect(panel.currentPage).to.equal('saver');
		expect(sent).to.deep.equal([['dim~80']]);
		// a redraw keeps the light
		await panel.sendPage();
		expect(sent[1]).to.include('dim~80');
		// the wake time is over: dark again, and the next tap is a first one
		await panel.showSaver();
		expect(sent[2]).to.deep.equal(['dim~1']);
		await tap();
		expect(panel.currentPage).to.equal('saver');
		await tap();
		expect(panel.currentPage).to.equal('plan');
		// back in the dark it starts over
		await panel.showSaver();
		expect(sent[sent.length - 1]).to.include('dim~1');
		await tap();
		expect(panel.currentPage).to.equal('saver');
		// by day one tap is enough
		await panel.setNight(false);
		expect(sent[sent.length - 1]).to.include('dim~8');
		await tap();
		expect(panel.currentPage).to.equal('plan');
	});

	it('stays dark without wake time', async () => {
		const { panel, sent } = setup({ nightWake: 0 });
		await panel.setNight(true);
		sent.length = 0;
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p3~10~10'));
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('wake'));
		expect(panel.currentPage).to.equal('saver');
		expect(sent).to.have.length(0);
	});

	it('returns to the normal saver brightness in the morning', async () => {
		const { panel, sent } = setup({ dimSaver: 25 });
		await panel.setNight(true);
		sent.length = 0;
		await panel.setNight(false);
		expect(panel.isNight).to.equal(false);
		expect(sent[0]).to.include('dim~25');
	});

	it('does not draw before the connection is up', async () => {
		const { panel, sent } = setup();
		await panel.setNight(true, false);
		expect(panel.currentPage).to.equal('saver');
		expect(sent).to.have.length(0);
	});

	const OWN: PageView = { kind: 'departures', page: { title: 'BAHN', chip: '', rows: [] } };

	it('sends the accent color and uses it on the floor plan', async () => {
		const { panel, sent } = setup({ accent: '#00FF00' });
		await panel.sendPage();
		expect(sent[0][0]).to.equal('theme~2016~4226');
		expect(sent[0].some(message => message.startsWith('fp~r~') && message.includes('~2016~'))).to.equal(true);
	});

	it('starts on the page chosen in the settings', () => {
		const { panel } = setup({ startPage: 'page:bahn', getPage: () => OWN });
		expect(panel.currentPage).to.equal('page');
		expect(panel.shownPage).to.equal('bahn');
	});

	it('keeps the line through a cancelled departure with its row', async () => {
		const row = {
			line: 'S 1',
			direction: 'Nord',
			color: 1,
			minutes: 5,
			delay: 0,
			cancelled: true,
			sub: 'Fällt aus',
			when: '5 min',
		};
		let rows = [row];
		const getPage = (): PageView => ({ kind: 'departures', page: { title: 'BAHN', chip: '', rows } });
		const { panel, sent } = setup({ startPage: 'page:bahn', getPage });
		await panel.sendOwnPage();
		sent.length = 0;

		// only the minutes: the row and its line stay
		rows = [{ ...row, when: '4 min' }];
		await panel.sendOwnPage();
		expect(sent.flat()).to.deep.equal(['ab~w~64~4 min~1']);
		sent.length = 0;

		// the row is drawn again, so its line has to follow
		rows = [{ ...row, when: '4 min', sub: 'Entfällt' }];
		await panel.sendOwnPage();
		expect(sent.flat().map(message => message.slice(0, 4))).to.deep.equal(['ab~r', 'dr~f']);
		sent.length = 0;

		// as many messages as before, but one row more
		rows = [
			{ ...row, cancelled: false },
			{ ...row, cancelled: false },
		];
		await panel.sendOwnPage();
		expect(sent.flat()[0]).to.equal('fp~clr');
	});

	it('falls back to the floor plan when the start page is gone', () => {
		const { panel } = setup({ startPage: 'page:weg', getPage: () => undefined });
		expect(panel.currentPage).to.equal('plan');
	});

	it('comes back to the start page after the screensaver', async () => {
		const { panel } = setup({ startPage: 'menu', getMenu: () => [] });
		await panel.showSaver();
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('wake'));
		expect(panel.currentPage).to.equal('menu');
	});

	it('goes home only from other pages and not from the screensaver', async () => {
		const { panel, sent } = setup({ startPage: 'menu', getMenu: () => [] });
		await panel.goHome();
		expect(sent).to.have.length(0);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('nav~back'));
		expect(panel.currentPage).to.equal('plan');
		await panel.goHome();
		expect(panel.currentPage).to.equal('menu');
		await panel.showSaver();
		await panel.goHome();
		expect(panel.currentPage).to.equal('saver');
	});

	it('reports the versions of the hello', async () => {
		const seen: string[] = [];
		const { panel } = setup({ onHello: (tft, model) => seen.push(tft, model) });
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('hello~0.2.0~0.1~eu~480~320'));
		expect(seen).to.deep.equal(['0.2.0', 'eu']);
	});

	it('sends what comes in while a message is under way together and with a gap', async () => {
		const sent: { at: number; messages: string[] }[] = [];
		const panel = new Panel({
			topic: 'p',
			publish: (_topic, payload) => {
				sent.push({ at: Date.now(), messages: (JSON.parse(payload) as { m: string[] }).m });
				return Promise.resolve();
			},
			getRooms: () => ROOMS,
			onRoomTap: () => undefined,
			sendGap: 60,
		});
		await Promise.all([panel.sendTime(), panel.sendTime(), panel.sendTime()]);
		expect(sent).to.have.length(2);
		expect(sent[0].messages).to.have.length(1);
		expect(sent[1].messages).to.have.length(2);
		expect(sent[1].at - sent[0].at).to.be.at.least(55);
	});

	it('redraws after a damaged message, but not in a burst', async () => {
		const { panel, sent } = setup();
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('bad~b'));
		expect(sent).to.have.length(1);
		expect(sent[0].some(message => message.startsWith('fp~r~'))).to.equal(true);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('bad~r'));
		expect(sent).to.have.length(1);
	});

	it('opens a page from a tile, the back arrow returns to the tiles', async () => {
		const tiles: PageView = { kind: 'tiles', page: { title: 'T', chip: '', tiles: [] } };
		const screen: PageView = {
			kind: 'screen',
			page: { title: 'L', chip: '', status: 'OBEN', canStop: false },
		};
		const { panel } = setup({ startPage: 'page:raum', getPage: id => (id === 'kino' ? screen : tiles) });
		await panel.showPage('kino');
		expect(panel.shownPage).to.equal('kino');
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~20~-30'));
		expect(panel.shownPage).to.equal('raum');
	});

	describe('PIN', () => {
		const service: PageView = {
			kind: 'service',
			page: {
				title: 'SERVICE',
				tft: '0.2.0',
				driver: '0.1.2',
				shipped: '0.2.0',
				ip: '',
				rssi: '',
				relays: [false, false],
			},
		};
		const locked = (): ReturnType<typeof setup> =>
			setup({
				getMenu: () => [menuEntry('service', 'SERVICE')],
				getPage: () => service,
				isProtected: () => true,
				checkPin: pin => pin === '1234',
			});
		const key = (panel: Panel, x: number, y: number): Promise<void> =>
			panel.handleMqtt('tele/nspanel_dev/RESULT', result(`xy~p4~${x - 16}~${y - 64}`));
		const type = async (panel: Panel, digits: [number, number][]): Promise<void> => {
			for (const [x, y] of digits) {
				await key(panel, x, y);
			}
		};
		const PIN_1234: [number, number][] = [
			[240, 40],
			[320, 40],
			[400, 40],
			[240, 120],
		];
		const OK: [number, number] = [400, 260];
		const WRONG: [number, number][] = [[240, 40], OK];

		describe('key under the finger', () => {
			const wait = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms));
			const touch = (panel: Panel, text: string): Promise<void> =>
				panel.handleMqtt('tele/nspanel_dev/RESULT', result(text));

			it('lights up at once and goes dark after the finger is lifted', async () => {
				const { panel, sent } = setup({ pinSet: () => true, checkPin: () => false });
				await panel.askPin('SCHLOSS', () => undefined);
				sent.length = 0;
				await touch(panel, 'dn~p4~310~50');
				expect(sent.flat()).to.deep.equal(['dr~t~304~88~74~68~4226~64325~1~1~5']);
				await touch(panel, 'xy~p4~310~50~310~50');
				expect(sent.flat()[1]).to.match(/^pn~s~1~/);
				await wait(200);
				expect(sent.flat().slice(2)).to.deep.equal(['dr~t~304~88~74~68~63390~6372~1~1~5']);
			});

			it('draws nothing on the page the right PIN opened', async () => {
				const { panel, sent } = setup({ pinSet: () => true, checkPin: () => true });
				await panel.askPin('SCHLOSS', () => undefined);
				await touch(panel, 'dn~p4~390~200');
				await touch(panel, 'xy~p4~390~200~390~200');
				expect(panel.currentPage).to.equal('plan');
				sent.length = 0;
				await wait(200);
				expect(sent).to.deep.equal([]);
			});

			it('leaves the other pages alone', async () => {
				const { panel, sent } = setup();
				await panel.sendPage();
				sent.length = 0;
				await touch(panel, 'dn~p2~310~50');
				await touch(panel, 'xy~p2~900~900');
				await wait(200);
				expect(sent).to.deep.equal([]);
			});
		});

		describe('without a PIN in the settings', () => {
			const noPin = (): ReturnType<typeof setup> =>
				setup({
					getPage: () => service,
					isProtected: () => true,
					checkPin: () => false,
					pinSet: () => false,
				});

			it('keeps a protected page locked and says why in big letters, without a keypad', async () => {
				const { panel, sent } = noPin();
				await panel.showPage('service');
				expect(panel.currentPage).to.equal('pin');
				const first = sent.flat();
				expect(first.some(message => message.includes('KEINE PIN GESETZT'))).to.equal(true);
				expect(first.some(message => message.startsWith('pn~'))).to.equal(false);
				const before = sent.length;
				for (let i = 0; i < 4; i++) {
					await type(panel, [...PIN_1234, OK]);
				}
				expect(panel.currentPage).to.equal('pin');
				// taps on the hint send nothing, no keypad dots over the hint
				expect(sent.length).to.equal(before);
			});

			it('does not run a protected action', async () => {
				const { panel, sent } = noPin();
				let ran = false;
				await panel.askPin('SCHLOSS', () => {
					ran = true;
				});
				expect(sent.flat().some(message => message.includes('KEINE PIN GESETZT'))).to.equal(true);
				await type(panel, [...PIN_1234, OK]);
				expect(ran).to.equal(false);
			});
		});

		it('asks before a protected page opens', async () => {
			const { panel, sent } = locked();
			await panel.showPage('service');
			expect(panel.currentPage).to.equal('pin');
			expect(sent[0]).to.include('pn~k~PIN EINGEBEN');
		});

		it('opens the page with the right PIN and keeps it open', async () => {
			const { panel } = locked();
			await panel.showPage('service');
			await type(panel, [...PIN_1234, OK]);
			expect(panel.shownPage).to.equal('service');
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~20~-30'));
			await panel.showPage('service');
			expect(panel.shownPage).to.equal('service');
		});

		it('shows the dots and deletes', async () => {
			const { panel, sent } = locked();
			await panel.showPage('service');
			await type(panel, [PIN_1234[0], PIN_1234[1], [240, 260]]);
			expect(sent.at(-1)?.[0]).to.match(/^pn~s~1~/);
		});

		it('locks after three mistakes, also against the right PIN', async () => {
			const { panel, sent } = locked();
			await panel.showPage('service');
			await type(panel, [...WRONG, ...WRONG]);
			expect(sent.at(-1)?.[0]).to.contain('Falsch, noch 1 Versuch');
			await type(panel, WRONG);
			expect(sent.at(-1)?.[0]).to.contain('Gesperrt');
			await type(panel, [...PIN_1234, OK]);
			expect(panel.currentPage).to.equal('pin');
		});

		it('asks again after the screensaver', async () => {
			const { panel } = locked();
			await panel.showPage('service');
			await type(panel, [...PIN_1234, OK]);
			await panel.showSaver();
			await panel.showPage('service');
			expect(panel.currentPage).to.equal('pin');
		});

		it('asks again after the lock button', async () => {
			const { panel } = locked();
			await panel.showPage('service');
			await type(panel, [...PIN_1234, OK]);
			await key(panel, 400, 30);
			await panel.showPage('service');
			expect(panel.currentPage).to.equal('pin');
		});

		it('leaves the keypad with the back arrow', async () => {
			const { panel } = locked();
			await panel.showPage('service');
			await key(panel, 30, 30);
			expect(panel.currentPage).to.equal('plan');
		});

		it('does not start on a protected page and does not open by itself', async () => {
			const { panel } = setup({ startPage: 'page:service', getPage: () => service, isProtected: () => true });
			expect(panel.currentPage).to.equal('plan');
			await panel.openPageNow('service');
			expect(panel.currentPage).to.equal('plan');
		});
	});

	describe('long press', () => {
		const service: PageView = {
			kind: 'network',
			page: {
				title: 'S',
				shows: { online: false, down: false, up: false, devices: false },
				since: '',
				down: '',
				up: '',
				unit: '',
				devices: '',
				ssid: '',
			},
		};
		const tap = (panel: Panel, x: number, y: number): Promise<void> =>
			panel.handleMqtt('tele/nspanel_dev/RESULT', result(`xy~p2~${x}~${y}`));

		it('opens the page from the title after a second', async () => {
			const { panel } = setup({ longPressPage: 'service', getPage: () => service });
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('dn~0'));
			(panel as unknown as { pressedAt: number }).pressedAt = Date.now() - 1100;
			await tap(panel, 50, -32);
			expect(panel.shownPage).to.equal('service');
		});

		it('ignores a short press and other places', async () => {
			const { panel } = setup({ longPressPage: 'service', getPage: () => service });
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('dn~0'));
			await tap(panel, 50, -32);
			expect(panel.shownPage).to.equal('');
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('dn~0'));
			(panel as unknown as { pressedAt: number }).pressedAt = Date.now() - 1100;
			await tap(panel, 50, 100);
			expect(panel.shownPage).to.equal('');
		});

		it('acts after a second while the finger is still down, and not again when it is lifted (HMI 0.5.0)', async () => {
			const { panel, sent } = setup({ longPressPage: 'service', getPage: () => service });
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('dn~p2~50~-32'));
			expect(panel.shownPage).to.equal('');
			await new Promise(resolve => setTimeout(resolve, 1100));
			expect(panel.shownPage).to.equal('service');
			const before = sent.length;
			await tap(panel, 50, -32);
			expect(sent.length).to.equal(before);
		});

		it('does nothing before the second is over', async () => {
			const { panel } = setup({ longPressPage: 'service', getPage: () => service });
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('dn~p2~50~-32'));
			await tap(panel, 50, -32);
			await new Promise(resolve => setTimeout(resolve, 1100));
			expect(panel.shownPage).to.equal('');
		});
	});

	it('finds the way back through several tile pages and from the keypad', async () => {
		const tiles: PageView = { kind: 'tiles', page: { title: 'T', chip: '', tiles: [] } };
		const { panel } = setup({ startPage: 'page:a', getPage: () => tiles, isProtected: id => id === 'geheim' });
		const back = (): Promise<void> => panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~20~-30'));
		await panel.showPage('b');
		await panel.showPage('c');
		await panel.showPage('geheim');
		expect(panel.currentPage).to.equal('pin');
		// cancelled: the page with the tile, not the floor plan
		await back();
		expect(panel.shownPage).to.equal('c');
		await back();
		expect(panel.shownPage).to.equal('b');
		await back();
		expect(panel.shownPage).to.equal('a');
		await back();
		expect(panel.currentPage).to.equal('plan');
	});

	it('ignores a tile whose page is gone', async () => {
		const { panel } = setup({ getPage: () => undefined });
		await panel.showPage('weg');
		expect(panel.currentPage).to.equal('plan');
	});

	describe('season', () => {
		const NEW_YEAR = { year: 2027, text: 'FROHES NEUES JAHR' };

		it('switches the lights on before the time, with the greeting in place of the date', async () => {
			const { panel, sent } = setup({ getDecoration: () => ({ scene: ['snw~1'], line: 'FROHE WEIHNACHTEN' }) });
			await panel.showSaver();
			const time = sent[0].findIndex(m => m.startsWith('time~'));
			expect(sent[0][time]).to.match(/~FROHE WEIHNACHTEN$/);
			expect(sent[0][time - 1]).to.equal('snw~1');
			expect(sent[0][time - 2]).to.match(/^pg~saver~/);
		});

		it('covers the screensaver with the winter scene and brings it back', async () => {
			const { panel, sent } = setup();
			expect(await panel.showScene()).to.equal(false);
			await panel.showSaver();
			expect(await panel.showScene()).to.equal(true);
			expect(sent[1][0]).to.equal('snw~2');
			expect(sent[1][1]).to.match(/^time~/);
			await panel.endScene();
			expect(sent[2].some(m => m.startsWith('pg~saver~'))).to.equal(true);
			// ended already
			await panel.endScene();
			expect(sent).to.have.length(3);
			// a tap opens the start page, the end of the scene changes nothing then
			await panel.showScene();
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p3~100~100'));
			expect(panel.currentPage).to.equal('plan');
			const before = sent.length;
			await panel.endScene();
			expect(sent).to.have.length(before);
		});

		it('shows no winter scene at night', async () => {
			const { panel } = setup();
			await panel.setNight(true);
			expect(await panel.showScene()).to.equal(false);
		});

		it('keeps the fireworks until a tap, the idle timers do not end them', async () => {
			let done = 0;
			const { panel, sent } = setup({ onFireworksDone: () => done++ });
			expect(await panel.showFireworks(NEW_YEAR)).to.equal(true);
			expect(sent[0]).to.include.members(['dim~100', 'pg~fw~~~p3', 'fw~2027~FROHES NEUES JAHR']);
			await panel.showSaver();
			await panel.goHome();
			expect(panel.currentPage).to.equal('fireworks');
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p3~100~100'));
			expect(panel.currentPage).to.equal('plan');
			expect(done).to.equal(1);
		});

		it('ends the fireworks with the screensaver when nobody taps', async () => {
			const { panel } = setup();
			await panel.showFireworks(NEW_YEAR);
			await panel.endFireworks();
			expect(panel.currentPage).to.equal('saver');
		});

		it('lets the night end the fireworks, unless they may stay', async () => {
			const dark = setup();
			await dark.panel.showFireworks(NEW_YEAR);
			await dark.panel.setNight(true);
			expect(dark.panel.currentPage).to.equal('saver');

			const { panel, sent } = setup({ fireworksAtNight: true });
			await panel.showFireworks(NEW_YEAR);
			await panel.setNight(true);
			expect(panel.currentPage).to.equal('fireworks');
			// without wake time a tap makes the panel dark again
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p3~100~100'));
			expect(panel.currentPage).to.equal('saver');
			expect(sent[sent.length - 1]).to.include('dim~0');
		});
	});
});
