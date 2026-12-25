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
				getMenu: () => [{ id: 'muell', name: 'Müll', icon: 0, status: 'morgen: Bio', attention: true }],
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
			expect(sent[0]).to.include('mn~t~0~1~0~MÜLL~morgen: Bio');
			sent.length = 0;
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~20~20'));
			expect(panel.currentPage).to.equal('page');
			expect(panel.shownPage).to.equal('muell');
			expect(sent[0]).to.include('rm~hdr~MÜLLABFUHR~Di 27.10.');
			expect(sent[0]).to.include('ls~e~Keine Termine gefunden');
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
				getMenu: () => [{ id: 'e', name: 'Energie', icon: 2, status: '', attention: false }],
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
			const entries = Array.from({ length: 8 }, (_, i) => ({
				id: `s${i}`,
				name: `Seite ${i}`,
				icon: 0,
				status: '',
				attention: false,
			}));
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
			const shows = (name: string): boolean => sent[sent.length - 1].some(line => line.includes(name));
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~420~-30'));
			expect(sent[sent.length - 1]).to.include('rm~hdr~SEITEN~1/2');
			expect(shows('SEITE 0')).to.equal(true);
			// the chip turns the page
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~330~-40'));
			expect(sent[sent.length - 1]).to.include('rm~hdr~SEITEN~2/2');
			expect(shows('SEITE 6')).to.equal(true);
			// a swipe to the right goes back, it is no tap on a tile
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~60~60~200~70'));
			expect(panel.currentPage).to.equal('menu');
			expect(sent[sent.length - 1]).to.include('rm~hdr~SEITEN~1/2');
			// a short move stays a tap
			await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p4~60~60~80~62'));
			expect(panel.currentPage).to.equal('menu');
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
				getMenu: () => [{ id: 'service', name: 'SERVICE', icon: 6, status: '', attention: false }],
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
			page: { title: 'S', since: '', down: '', up: '', unit: '', devices: '', ssid: '' },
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
