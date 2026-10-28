import { expect } from 'chai';
import type { RoomView } from './floorplan';
import { Panel } from './panel';
import type { TileView } from './protocol';
import type { WeatherView } from './weather';

const ROOMS: RoomView[] = [
	{ name: 'WOHNEN', rects: [[8, 8, 200, 130]], floor: 'EG', active: true, temp: '21,5°', window: false },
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
	},
	{ name: 'SCHLAFEN', rects: [[8, 8, 200, 130]], floor: 'OG', active: false, temp: '', window: false },
];

function setup(tiles: TileView[]): {
	panel: Panel;
	sent: { topic: string; messages: string[] }[];
	taps: number[];
	roomTaps: number[];
} {
	const sent: { topic: string; messages: string[] }[] = [];
	const taps: number[] = [];
	const roomTaps: number[] = [];
	const panel = new Panel({
		topic: 'nspanel_dev',
		title: 'TEST',
		publish: (topic, payload) => {
			sent.push({ topic, messages: (JSON.parse(payload) as { m: string[] }).m });
			return Promise.resolve();
		},
		getTiles: () => tiles,
		getRooms: () => ROOMS,
		onTap: slot => taps.push(slot),
		onRoomTap: index => roomTaps.push(index),
		floors: ['EG', 'OG'],
	});
	return { panel, sent, taps, roomTaps };
}

const TILES: TileView[] = [
	{ label: 'LICHT', value: 'AN', active: true },
	{ label: 'STECKDOSE', value: 'AUS', active: false },
];

describe('Panel', () => {
	it('subscribes to RESULT and LWT', () => {
		expect(setup(TILES).panel.subscriptions).to.deep.equal(['tele/nspanel_dev/RESULT', 'tele/nspanel_dev/LWT']);
	});

	it('answers hello with theme, time, page and tiles', async () => {
		const { panel, sent } = setup(TILES);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"hello~0.1.0~0.1~eu~480~320"}');
		expect(sent).to.have.length(1);
		expect(sent[0].topic).to.equal('cmnd/nspanel_dev/NspSend');
		const m = sent[0].messages;
		expect(m[0]).to.match(/^theme~bg=2178/);
		expect(m[1]).to.equal('dim~100');
		expect(m[2]).to.match(/^time~\d\d:\d\d~/);
		expect(m[3]).to.equal('pg~grid6~TEST~GRUNDRISS >~p1');
		expect(m[4]).to.equal('tile~0~toggle~accent~0~LICHT~AN~');
		expect(m[5]).to.equal('tile~1~toggle~tile~0~STECKDOSE~AUS~');
		expect(m.slice(6)).to.deep.equal([2, 3, 4, 5].map(slot => `tile~${slot}~off~tile~0~~~`));
	});

	it('resends the page when the panel comes online', async () => {
		const { panel, sent } = setup(TILES);
		await panel.handleMqtt('tele/nspanel_dev/LWT', 'Offline');
		expect(sent).to.have.length(0);
		await panel.handleMqtt('tele/nspanel_dev/LWT', 'Online');
		expect(sent).to.have.length(1);
	});

	it('reports taps, ignores other actions and other panels', async () => {
		const { panel, sent, taps } = setup(TILES);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"btn~p1~1~tap"}');
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"btn~p1~0~long"}');
		await panel.handleMqtt('tele/anderes/RESULT', '{"NspRecv":"btn~p1~0~tap"}');
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRaw":"88"}');
		expect(taps).to.deep.equal([1]);
		expect(sent).to.have.length(0);
	});

	it('sends a single changed tile', async () => {
		const { panel, sent } = setup(TILES);
		await panel.sendTile(1);
		await panel.sendTile(5);
		expect(sent).to.have.length(1);
		expect(sent[0].messages).to.deep.equal(['tile~1~toggle~tile~0~STECKDOSE~AUS~']);
	});

	it('survives publish errors', async () => {
		const panel = new Panel({
			topic: 'x',
			title: 'T',
			publish: () => Promise.reject(new Error('offline')),
			getTiles: () => TILES,
			getRooms: () => ROOMS,
			onTap: () => undefined,
			onRoomTap: () => undefined,
		});
		await panel.sendPage();
	});

	it('switches to the floor plan and draws it', async () => {
		const { panel, sent } = setup(TILES);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"nav~next"}');
		expect(panel.currentPage).to.equal('plan');
		const m = sent[0].messages;
		expect(m[1]).to.equal('dim~100');
		expect(m[3]).to.equal('pg~fp~HAUS~~p2');
		expect(m[4]).to.equal('fp~hdr~HAUS~EG|OG~0');
		expect(m[5]).to.equal('fp~clr');
		expect(m[6]).to.equal('fp~r~8~8~200~130~14658~64325~WOHNEN~21,5°~1~0~');
		expect(m[7]).to.equal('fp~r~0~150~50~50~6372~8518~L~~0~1~');
		expect(m[8]).to.equal('fp~r~50~170~50~30~6372~8518~~~0~0~');
		expect(m[9]).to.equal('fp~b~48~172~4~26~6372');
		expect(m[10]).to.equal('fp~done');
		expect(m).to.have.length(11);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"nav~home"}');
		expect(panel.currentPage).to.equal('tiles');
	});

	it('maps floor plan taps to rooms and ignores tiles updates on the plan page', async () => {
		const { panel, sent, taps, roomTaps } = setup(TILES);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"xy~p2~10~10"}');
		expect(roomTaps).to.deep.equal([]);
		await panel.navigate('next');
		sent.length = 0;
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"xy~p2~10~10"}');
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"xy~p2~70~180"}');
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"xy~p2~300~300"}');
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"btn~p1~0~tap"}');
		await panel.sendTile(0);
		expect(roomTaps).to.deep.equal([0, 1]);
		expect(taps).to.deep.equal([]);
		expect(sent).to.have.length(0);
		await panel.sendRooms();
		expect(sent).to.have.length(1);
	});

	it('shows the screensaver with weather and returns on wake', async () => {
		const weather: WeatherView = {
			symbol: 2,
			temp: '7°',
			text: 'Teils bewölkt',
			feels: 'Gefühlt 5°',
			wind: '',
			days: [{ label: 'Heute', symbol: 5, range: '3/9°' }],
		};
		const sent: string[][] = [];
		let activity = 0;
		const panel = new Panel({
			topic: 'p',
			title: 'T',
			publish: (_topic, payload) => {
				sent.push((JSON.parse(payload) as { m: string[] }).m);
				return Promise.resolve();
			},
			getTiles: () => TILES,
			getRooms: () => ROOMS,
			getWeather: () => weather,
			dimSaver: 15,
			dimActive: 90,
			onActivity: () => activity++,
			onTap: () => undefined,
			onRoomTap: () => undefined,
		});
		await panel.navigate('next');
		await panel.showSaver();
		expect(panel.currentPage).to.equal('saver');
		const m = sent[1];
		expect(m[1]).to.equal('dim~15');
		expect(m[2]).to.equal('pg~saver~~~p3');
		expect(m[3]).to.match(/^time~/);
		expect(m[4]).to.equal('wx~2~7°~Teils bewölkt~Gefühlt 5°~');
		expect(m[5]).to.equal('fc~0~Heute~5~3/9°');
		// no tile or navigation traffic while the saver is on
		sent.length = 0;
		await panel.sendTile(0);
		await panel.sendRooms();
		await panel.navigate('next');
		expect(sent).to.have.length(0);
		await panel.sendWeather();
		expect(sent).to.have.length(1);
		await panel.handleMqtt('tele/p/RESULT', '{"NspRecv":"wake"}');
		expect(panel.currentPage).to.equal('plan');
		expect(sent[1][1]).to.equal('dim~90');
		expect(activity).to.equal(1);
	});

	it('switches floors with the header tabs and taps rooms of the shown floor only', async () => {
		const { panel, sent, roomTaps } = setup(TILES);
		await panel.navigate('next');
		sent.length = 0;
		// second tab: x 180..224 on the screen, y 16..48 -> relative to the drawing area (16, 64)
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"xy~p2~170~-32"}');
		expect(sent).to.have.length(1);
		expect(sent[0].messages).to.contain('fp~hdr~HAUS~EG|OG~1');
		expect(sent[0].messages.filter(m => m.startsWith('fp~r~'))).to.have.length(1);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"xy~p2~10~10"}');
		expect(roomTaps).to.deep.equal([2]);
		// tapping the active tab again changes nothing
		sent.length = 0;
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"xy~p2~170~-32"}');
		expect(sent).to.have.length(0);
		// the title leaves the floor plan
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"xy~p2~-4~-32"}');
		expect(panel.currentPage).to.equal('tiles');
	});
});
