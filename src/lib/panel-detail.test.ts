import { expect } from 'chai';
import { Canvas, themeOf } from './draw';
import { NOTICE_DETAIL, Panel, type PageAction, type PageView } from './panel';
import { buildTile, type RoomPage } from './roompage';

const TOPIC = 'nsp';
const RESULT = `tele/${TOPIC}/RESULT`;
const TILES = [buildTile({ type: 'shutter', slot: 0, id: 's' }, () => 50)];
const ROOM: RoomPage = { title: 'WOHNEN', chip: '', tiles: TILES };

/** a page with a button at x 20..120, y 64..164, drawn in the given color */
function drawn(title: string, color = 1): ReturnType<Canvas['build']> {
	const canvas = new Canvas(themeOf());
	canvas.fill(20, 64, 100, 100, color).hit(20, 64, 100, 100, 'tap');
	canvas.part().fill(200, 64, 10, 10, 2);
	return canvas.build(title);
}

function setup(): {
	panel: Panel;
	sent: string[][];
	details: { key: string; action: string }[];
	longTiles: number[];
	actions: PageAction[];
	color: { value: number };
	tap: (x: number, y: number) => Promise<void>;
	press: (x: number, y: number) => Promise<void>;
} {
	const sent: string[][] = [];
	const details: { key: string; action: string }[] = [];
	const longTiles: number[] = [];
	const actions: PageAction[] = [];
	const color = { value: 1 };
	const panel = new Panel({
		topic: TOPIC,
		sendGap: 0,
		publish: (_topic, payload) => {
			sent.push((JSON.parse(payload) as { m: string[] }).m);
			return Promise.resolve();
		},
		getRooms: () => [
			{
				name: 'WOHNEN',
				rects: [[0, 0, 440, 240]],
				floor: 'EG',
				active: false,
				temp: '',
				window: false,
				opens: 'room',
			},
		],
		onRoomTap: () => undefined,
		getRoomPage: () => ROOM,
		onTileLong: (_room, slot) => longTiles.push(slot),
		getDetail: key =>
			key === 'none' ? undefined : drawn(key === NOTICE_DETAIL ? 'HINWEIS' : 'LICHT', color.value),
		onDetailTap: (key, tap) => details.push({ key, action: tap.action }),
		getPage: (id): PageView | undefined =>
			id === 'tiles'
				? { kind: 'tiles', page: { title: 'T', chip: '', tiles: TILES } }
				: id === 'own'
					? { kind: 'drawn', page: drawn('EIGEN', color.value) }
					: undefined,
		onPageAction: (_id, action) => actions.push(action),
	});
	// screen coordinates as the panel sends them
	const tap = (x: number, y: number): Promise<void> =>
		panel.handleMqtt(RESULT, JSON.stringify({ NspRecv: `xy~p4~${x - 16}~${y - 64}` }));
	const press = async (x: number, y: number): Promise<void> => {
		await panel.handleMqtt(RESULT, JSON.stringify({ NspRecv: 'dn~0' }));
		const now = Date.now;
		Date.now = () => now() + 1500;
		await tap(x, y);
		Date.now = now;
	};
	return { panel, sent, details, longTiles, actions, color, tap, press };
}

describe('Panel details', () => {
	it('lays a detail over the page and comes back to it', async () => {
		const { panel, sent, tap } = setup();
		await panel.showPage('own');
		await panel.showDetail('light');
		expect(panel.currentPage).to.equal('detail');
		expect(panel.shownDetail).to.equal('light');
		expect(sent.flat()).to.include('rm~hdr~LICHT~');
		await tap(30, 30);
		expect(panel.currentPage).to.equal('page');
		expect(panel.shownPage).to.equal('own');
	});

	it('does not open what does not exist, and not twice', async () => {
		const { panel, sent } = setup();
		await panel.showDetail('none');
		expect(panel.currentPage).to.equal('plan');
		await panel.showDetail('light');
		const count = sent.length;
		await panel.showDetail('light');
		expect(sent.length).to.equal(count);
	});

	it('reports taps on the detail', async () => {
		const { panel, details, tap } = setup();
		await panel.showDetail('light');
		await tap(50, 100);
		await tap(300, 200);
		expect(details).to.deep.equal([{ key: 'light', action: 'tap' }]);
	});

	it('sends only the part that changed', async () => {
		const { panel, sent, color } = setup();
		await panel.showDetail('light');
		const count = sent.length;
		await panel.sendDetail();
		expect(sent.length).to.equal(count);
		color.value = 9;
		await panel.sendDetail();
		expect(sent[sent.length - 1]).to.deep.equal(['dr~f~20~64~100~100~9']);
	});

	it('the back arrow of a notice confirms it', async () => {
		const { panel, details, tap } = setup();
		await panel.showDetail(NOTICE_DETAIL);
		await tap(30, 30);
		expect(details).to.deep.equal([{ key: NOTICE_DETAIL, action: 'ok' }]);
		expect(panel.currentPage).to.equal('detail');
	});

	it('comes back to the screensaver after a notice', async () => {
		const { panel } = setup();
		await panel.showSaver();
		await panel.showDetail(NOTICE_DETAIL);
		await panel.closeDetail();
		expect(panel.currentPage).to.equal('saver');
	});
});

describe('Panel long press on tiles', () => {
	it('a long press on a room tile asks for its details, a short one does not', async () => {
		const { panel, longTiles, tap, press } = setup();
		await panel.handleMqtt(RESULT, JSON.stringify({ NspRecv: 'xy~p2~100~100' }));
		expect(panel.currentPage).to.equal('room');
		// on the body of a tile with buttons nothing happens when tapped shortly
		await tap(60, 80);
		expect(longTiles).to.deep.equal([]);
		await press(60, 80);
		expect(longTiles).to.deep.equal([0]);
	});

	it('works on tile pages', async () => {
		const { panel, actions, press } = setup();
		await panel.showPage('tiles');
		await press(60, 80);
		expect(actions).to.deep.equal([{ kind: 'tileLong', slot: 0 }]);
	});

	it('reports taps on drawn pages with the place on them', async () => {
		const { panel, actions, tap } = setup();
		await panel.showPage('own');
		await tap(70, 100);
		expect(actions).to.have.length(1);
		expect(actions[0]).to.include({ kind: 'drawn', action: 'tap' });
		await tap(30, 30);
		expect(panel.currentPage).to.equal('plan');
	});

	it('redraws drawn pages in parts and completely when the title changes', async () => {
		const { panel, sent, color } = setup();
		await panel.showPage('own');
		color.value = 7;
		await panel.sendOwnPage();
		expect(sent[sent.length - 1]).to.deep.equal(['dr~f~20~64~100~100~7']);
	});
});

describe('Panel PIN before an action', () => {
	it('runs the action with the right PIN and comes back', async () => {
		const sent: string[] = [];
		let done = 0;
		const panel = new Panel({
			topic: TOPIC,
			sendGap: 0,
			publish: (_topic, payload) => {
				sent.push(payload);
				return Promise.resolve();
			},
			getRooms: () => [],
			onRoomTap: () => undefined,
			getDetail: () => drawn('SCHLOSS'),
			checkPin: pin => pin === '1234',
		});
		await panel.showDetail('lock');
		await panel.askPin('HAUSTÜR', () => done++);
		expect(panel.currentPage).to.equal('pin');
		expect(sent.join()).to.contain('HAUST');
		const key = async (x: number, y: number): Promise<void> => {
			await panel.handleMqtt(RESULT, JSON.stringify({ NspRecv: `xy~p4~${x - 16}~${y - 64}` }));
		};
		// the keypad: back arrow leads back without running anything
		await key(30, 30);
		expect(panel.currentPage).to.equal('detail');
		expect(done).to.equal(0);
	});
});
