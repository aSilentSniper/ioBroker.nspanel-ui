import { expect } from 'chai';
import type { PageConfig, ScreenConfig } from './pages';
import {
	buildScreenPage,
	linkScreenTiles,
	sceneValue,
	screenHeaderMessage,
	screenIds,
	screenMessages,
	screenStatus,
	screenTapAt,
	screenWrites,
} from './screenpage';

const CONFIG: ScreenConfig = {
	room: 'Wohnzimmer',
	stateId: 's',
	stopId: 'stop',
	sceneTitle: 'KINOMODUS',
	sceneText: 'Leinwand runter',
	scene: [
		{ id: 's', value: true },
		{ id: 'licht', value: 10 },
	],
};
const up = (): boolean => false;
const page = buildScreenPage('LEINWAND', CONFIG, up);

describe('screen page', () => {
	it('gives a linked music tile the state of the first player', () => {
		const pages: PageConfig[] = [
			{ id: 'm', name: 'M', type: 'music', music: { players: [{ name: 'A', playingId: 'p' }] } },
		];
		expect(linkScreenTiles([{ type: 'music', pageId: 'm' }], pages)[0]).to.include({ id: 'p' });
	});

	it('gives a linked tile the datapoint of its page', () => {
		const pages: PageConfig[] = [{ id: 'kino', name: 'L', type: 'screen', screen: { stateId: 's', invert: true } }];
		const [linked, plain, gone] = linkScreenTiles(
			[
				{ type: 'screen', pageId: 'kino' },
				{ type: 'screen', id: 'x' },
				{ type: 'screen', id: 'y', pageId: 'weg' },
			],
			pages,
		);
		expect(linked).to.include({ id: 's', invert: true });
		expect(plain).to.include({ id: 'x' });
		expect(gone).to.include({ id: 'y' });
	});

	it('reads the status from a boolean or a position', () => {
		const status = (value: unknown, invert = false): string =>
			buildScreenPage('L', { stateId: 's', invert }, () => value as boolean).status;
		expect(status(false)).to.equal('OBEN');
		expect(status(true)).to.equal('UNTEN');
		expect(status(true, true)).to.equal('OBEN');
		expect(status(0)).to.equal('OBEN');
		expect(status(100)).to.equal('UNTEN');
		expect(status(40)).to.equal('40%');
		expect(status(40, true)).to.equal('60%');
		expect(status('100')).to.equal('UNTEN');
		expect(status(null)).to.equal('--');
		expect(buildScreenPage('L', {}, () => true).status).to.equal('--');
	});

	it('shows the scene only when it does something', () => {
		expect(page.scene).to.deep.equal({ title: 'KINOMODUS', text: 'Leinwand runter' });
		expect(buildScreenPage('L', { scene: [{ id: '', value: 1 }] }, up).scene).to.equal(undefined);
	});

	it('builds the messages', () => {
		expect(screenHeaderMessage(page)).to.equal('rm~hdr~LEINWAND~Wohnzimmer');
		expect(screenMessages(page)).to.deep.equal([
			'sc~st~Status~OBEN',
			'sc~b~0~1~HOCH',
			'sc~b~1~1~STOPP',
			'sc~b~2~1~RUNTER',
			'sc~k~KINOMODUS~Leinwand runter',
		]);
		const plain = screenMessages(buildScreenPage('L', { stateId: 's' }, up));
		expect(plain[2]).to.equal('sc~b~1~0~STOPP');
		expect(plain[4]).to.equal('sc~k~');
	});

	it('knows what a tap hits', () => {
		expect(screenTapAt(page, 30, 30)).to.deep.equal({ kind: 'back' });
		expect(screenTapAt(page, 300, 80)).to.deep.equal({ kind: 'command', command: 'up' });
		expect(screenTapAt(page, 300, 140)).to.deep.equal({ kind: 'command', command: 'stop' });
		expect(screenTapAt(page, 300, 200)).to.deep.equal({ kind: 'command', command: 'down' });
		expect(screenTapAt(page, 100, 270)).to.deep.equal({ kind: 'command', command: 'scene' });
		expect(screenTapAt(page, 100, 150)).to.equal(undefined);
		expect(screenTapAt(page, 300, 119)).to.equal(undefined);
	});

	it('ignores buttons that are not there', () => {
		const plain = buildScreenPage('L', { stateId: 's' }, up);
		expect(screenTapAt(plain, 300, 140)).to.equal(undefined);
		expect(screenTapAt(plain, 100, 270)).to.equal(undefined);
	});

	it('writes to the status datapoint without own buttons', () => {
		const config: ScreenConfig = { stateId: 's' };
		expect(screenWrites(config, 'down', () => false)).to.deep.equal([{ id: 's', value: true }]);
		expect(screenWrites(config, 'up', () => true)).to.deep.equal([{ id: 's', value: false }]);
		expect(screenWrites(config, 'down', () => 30)).to.deep.equal([{ id: 's', value: 100 }]);
		expect(screenWrites(config, 'up', () => 30)).to.deep.equal([{ id: 's', value: 0 }]);
		expect(screenWrites({ ...config, invert: true }, 'down', () => 30)).to.deep.equal([{ id: 's', value: 0 }]);
	});

	it('prefers own datapoints of the buttons', () => {
		const config: ScreenConfig = { stateId: 's', upId: 'u', downId: 'd' };
		expect(screenWrites(config, 'up', up)).to.deep.equal([{ id: 'u', value: true }]);
		expect(screenWrites(config, 'down', up)).to.deep.equal([{ id: 'd', value: true }]);
		expect(screenWrites(config, 'stop', up)).to.deep.equal([]);
		expect(screenWrites(CONFIG, 'stop', up)).to.deep.equal([{ id: 'stop', value: true }]);
	});

	it('writes all datapoints of the scene', () => {
		expect(screenWrites(CONFIG, 'scene', up)).to.deep.equal(CONFIG.scene);
		expect(screenWrites({ scene: [{ id: '', value: 1 }] }, 'scene', up)).to.deep.equal([]);
	});

	it('reads the value of a scene from a text field', () => {
		expect(sceneValue('true')).to.equal(true);
		expect(sceneValue('false')).to.equal(false);
		expect(sceneValue('10')).to.equal(10);
		expect(sceneValue('0,5')).to.equal('0,5');
		expect(sceneValue('kino')).to.equal('kino');
		expect(sceneValue('')).to.equal('');
	});

	it('lists the datapoint and says the status in the menu', () => {
		expect(screenIds(CONFIG)).to.deep.equal(['s']);
		expect(screenIds(undefined)).to.deep.equal([]);
		expect(screenStatus(CONFIG, () => true).status).to.equal('UNTEN');
	});
});
