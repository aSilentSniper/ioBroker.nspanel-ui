import { expect } from 'chai';
import { Panel } from './panel';
import type { TileView } from './protocol';

function setup(tiles: TileView[]): { panel: Panel; sent: { topic: string; messages: string[] }[]; taps: number[] } {
	const sent: { topic: string; messages: string[] }[] = [];
	const taps: number[] = [];
	const panel = new Panel({
		topic: 'nspanel_dev',
		title: 'TEST',
		publish: (topic, payload) => {
			sent.push({ topic, messages: (JSON.parse(payload) as { m: string[] }).m });
			return Promise.resolve();
		},
		getTiles: () => tiles,
		onTap: slot => taps.push(slot),
	});
	return { panel, sent, taps };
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
		expect(m[2]).to.equal('pg~grid6~TEST~~p1');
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
			onTap: () => undefined,
		});
		await panel.sendPage();
	});
});
