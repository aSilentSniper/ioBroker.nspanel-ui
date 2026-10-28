import { expect } from 'chai';
import type { RoomView } from './floorplan';
import { Panel } from './panel';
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

const WEATHER: WeatherView = {
	symbol: 2,
	temp: '7°',
	text: 'Teils bewölkt',
	feels: 'Gefühlt 5°',
	wind: '',
	days: [{ label: 'HEUTE', symbol: 5, range: '9° / 3°' }],
};

function setup(extra: { dimSaver?: number; dimActive?: number } = {}): {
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
		expect(m[0]).to.match(/^theme~bg=2178/);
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
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~10~10'));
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
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~170~-32'));
		expect(sent).to.have.length(1);
		expect(sent[0]).to.contain('fp~hdr~HAUS~EG|OG~1');
		expect(sent[0].filter(m => m.startsWith('fp~r~'))).to.have.length(1);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~10~10'));
		expect(roomTaps).to.deep.equal([2]);
		// tapping the active tab again changes nothing
		sent.length = 0;
		await panel.handleMqtt('tele/nspanel_dev/RESULT', result('xy~p2~170~-32'));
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
