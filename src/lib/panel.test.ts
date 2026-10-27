import { expect } from 'chai';
import { hitTest, type RoomView } from './floorplan';
import { Panel } from './panel';
import type { TileView } from './protocol';

const ROOMS: RoomView[] = [
	{ name: 'WOHNEN', rects: [[8, 8, 200, 130]], active: true, value: 'AN' },
	{
		name: 'L',
		rects: [
			[0, 150, 50, 50],
			[50, 170, 50, 30],
		],
		active: false,
		value: '',
	},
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
		hitTest: (x, y) => hitTest(ROOMS, x, y),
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
		expect(m[1]).to.match(/^time~\d\d:\d\d~/);
		expect(m[2]).to.equal('pg~grid6~TEST~GRUNDRISS >~p1');
		expect(m[3]).to.equal('tile~0~toggle~accent~0~LICHT~AN~');
		expect(m[4]).to.equal('tile~1~toggle~tile~0~STECKDOSE~AUS~');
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
			hitTest: () => -1,
		});
		await panel.sendPage();
	});

	it('switches to the floor plan and draws it', async () => {
		const { panel, sent } = setup(TILES);
		await panel.handleMqtt('tele/nspanel_dev/RESULT', '{"NspRecv":"nav~next"}');
		expect(panel.currentPage).to.equal('plan');
		const m = sent[0].messages;
		expect(m[2]).to.equal('pg~fp~GRUNDRISS~< KACHELN~p2');
		expect(m[3]).to.equal('fp~clr');
		expect(m[4]).to.match(/^fp~r~8~8~200~130~64325~8518~WOHNEN~AN~$/);
		expect(m[5]).to.match(/^fp~r~0~150~50~50~6372~8518~L~~$/);
		expect(m[6]).to.match(/^fp~r~50~170~50~30~6372~8518~~~$/);
		expect(m[7]).to.equal('fp~b~48~172~4~26~6372');
		expect(m[8]).to.equal('fp~done');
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
});
