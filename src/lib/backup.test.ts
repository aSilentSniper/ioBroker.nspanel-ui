import { expect } from 'chai';
import { buildBackup, parseBackup } from './backup';
import { serializePages, type PageConfig } from './pages';

const ROOMS = JSON.stringify([{ id: 'w', name: 'WOHNEN', rects: [[0, 0, 100, 100]] }]);
const PAGES: PageConfig[] = [
	{ id: 'muell', name: 'MÜLL', type: 'trash' },
	{ id: 'netz', name: 'NETZ', type: 'network', network: { ssid: 'Gast', password: 'geheim' } },
];
const NATIVE = {
	mqttUrl: 'mqtt://10.0.0.1:1883',
	mqttUser: 'ich',
	mqttPassword: 'broker-geheim',
	wifiPasswords: 'wlan-geheim',
	pinCode: '1234',
	updatePort: 8099,
	rooms: ROOMS,
	pages: serializePages(PAGES),
	floors: ['EG', 'OG'],
	planTitle: 'HAUS',
	accent: '#FF6B2C',
	saverTimeout: 60,
	noticeRules: [{ id: 'a.0.b', when: 'true', title: 'HINWEIS' }],
	weatherSource: 'pirate-weather',
	seasonMode: 'fixed',
	seasonSkipped: ['silvester'],
	panels: [
		{ id: 'panel1', name: 'Flur', topic: 'flur', own: {} },
		{ id: 'panel2', name: 'Bad', topic: 'bad', own: { pages: { pages: serializePages(PAGES) } } },
	],
};

describe('backup', () => {
	it('contains every area and survives the way back', () => {
		const parsed = parseBackup(buildBackup(NATIVE));
		expect(parsed.error).to.equal(undefined);
		expect(parsed.settings?.rooms).to.equal(ROOMS);
		expect(parsed.settings?.floors).to.deep.equal(['EG', 'OG']);
		expect(parsed.settings?.accent).to.equal('#FF6B2C');
		expect(parsed.settings?.noticeRules).to.have.length(1);
		expect(parsed.settings?.weatherSource).to.equal('pirate-weather');
		expect(parsed.settings?.seasonMode).to.equal('fixed');
		expect(parsed.settings?.seasonSkipped).to.deep.equal(['silvester']);
		expect(parsed.settings?.panels).to.have.length(2);
		expect(parsed.summary).to.equal('1 Kachel, 2 Seiten, 2 Panels');
	});

	it('leaves connection, passwords and the PIN out', () => {
		const text = buildBackup(NATIVE);
		for (const secret of ['mqttPassword', 'broker-geheim', 'wlan-geheim', 'pinCode', '1234', 'geheim']) {
			expect(text).not.to.include(secret);
		}
		expect(text).not.to.include('10.0.0.1');
		expect(parseBackup(text).settings?.mqttUrl).to.equal(undefined);
	});

	it('takes over nothing from a file that is broken', () => {
		const broken = (changes: object): string =>
			JSON.stringify({ format: 'nspanel-ui-backup', version: 1, settings: { rooms: ROOMS, ...changes } });
		expect(parseBackup('').error).to.equal('Noch nichts zum Prüfen.');
		expect(parseBackup('{kaputt').error).to.match(/^Kein gültiges JSON/);
		expect(parseBackup('{"a":1}').error).to.equal('Das ist keine Sicherung von NSPanel UI.');
		expect(parseBackup(broken({ rooms: '{kaputt' })).error).to.match(/^Grundriss:/);
		expect(parseBackup(broken({ rooms: '[{"name":"X"}]' })).error).to.match(/^Grundriss:/);
		expect(parseBackup(broken({ pages: '[{"name":"X","type":"gibtsnicht"}]' })).error).to.match(/^Seiten:/);
		expect(parseBackup(broken({ floors: 'EG' })).error).to.equal('Etagen: Liste erwartet.');
		expect(parseBackup(broken({ panels: [{ name: 'ohne id' }] })).error).to.equal(
			'Panels: Jedes Panel braucht eine ID.',
		);
		expect(parseBackup(broken({ saverTimeout: 'bald' })).error).to.equal('saverTimeout: Zahl erwartet.');
		expect(parseBackup(broken({})).settings?.rooms).to.equal(ROOMS);
	});

	it('saves the panel of a setup without a panel list and reads its own file', () => {
		const old = { panels: [], panelTopic: 'flur', rooms: ROOMS };
		const parsed = parseBackup(buildBackup(old));
		expect(parsed.error).to.equal(undefined);
		expect(parsed.settings?.panels[0].topic).to.equal('flur');
		const empty = JSON.stringify({ format: 'nspanel-ui-backup', version: 1, settings: { panels: [] } });
		expect(parseBackup(empty).error).to.equal(undefined);
	});

	it('refuses a backup of a newer version', () => {
		const text = JSON.stringify({ format: 'nspanel-ui-backup', version: 2, settings: {} });
		expect(parseBackup(text).error).to.equal('Die Sicherung stammt aus einer neueren Version.');
	});

	it('checks the own settings of a panel too', () => {
		const panels = [{ id: 'panel1', name: 'Flur', topic: 'flur', own: { plan: { rooms: '[{"name":"X"}]' } } }];
		const text = JSON.stringify({ format: 'nspanel-ui-backup', version: 1, settings: { panels } });
		expect(parseBackup(text).error).to.match(/^Flur, Grundriss:/);
	});

	it('takes only known settings', () => {
		const text = JSON.stringify({
			format: 'nspanel-ui-backup',
			version: 1,
			settings: { rooms: ROOMS, mqttPassword: 'fremd', pinCode: '0000' },
		});
		expect(Object.keys(parseBackup(text).settings ?? {})).to.deep.equal(['rooms']);
	});

	it('still reads the floor plan list of the old export', () => {
		const parsed = parseBackup(ROOMS);
		expect(parsed.settings).to.deep.equal({ rooms: ROOMS });
		expect(parsed.summary).to.equal('1 Kachel');
		expect(parseBackup('[{"name":"X"}]').error).to.match(/^Grundriss:/);
	});
});
