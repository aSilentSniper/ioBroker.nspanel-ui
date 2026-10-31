import { expect } from 'chai';
import type { NetworkConfig } from './pages';
import {
	buildNetworkPage,
	MAX_QR_MODULES,
	networkHeaderMessage,
	networkIds,
	networkMessages,
	networkStatus,
	networkTapAt,
	sinceText,
	wifiCode,
} from './networkpage';

const CONFIG: NetworkConfig = {
	onlineId: 'on',
	sinceId: 'since',
	downId: 'down',
	upId: 'up',
	devicesId: 'dev',
};
const VALUES: Record<string, boolean | number> = { on: true, since: 12 * 86400, down: 248, up: 47, dev: 37 };
const get = (id: string): boolean | number => VALUES[id];

describe('network page', () => {
	it('words the uptime', () => {
		expect(sinceText(12 * 86400)).to.equal('seit 12 Tagen');
		expect(sinceText(86400)).to.equal('seit 1 Tag');
		expect(sinceText(3 * 3600)).to.equal('seit 3 Stunden');
		expect(sinceText(3600)).to.equal('seit 1 Stunde');
		expect(sinceText('seit gestern')).to.equal('seit gestern');
		expect(sinceText(null)).to.equal('');
	});

	it('builds the page like the design', () => {
		const page = buildNetworkPage('NETZWERK', CONFIG, get);
		expect(page).to.include({ online: true, since: 'seit 12 Tagen', down: '248', up: '47', devices: '37' });
		expect(page.unit).to.equal('Mbit/s');
		expect(page.qr).to.equal(undefined);
	});

	it('converts the speed with own unit', () => {
		const page = buildNetworkPage('N', { ...CONFIG, speedDivide: 1000, speedUnit: 'kbit' }, () => 248000);
		expect(page).to.include({ down: '248', unit: 'kbit' });
	});

	it('shows gaps without values', () => {
		const page = buildNetworkPage('N', {}, () => null);
		expect(page).to.include({ down: '--', up: '--', devices: '--', since: '' });
		expect(page.online).to.equal(undefined);
	});

	it('uses the full width without a code', () => {
		const messages = networkMessages(buildNetworkPage('NETZWERK', CONFIG, get));
		expect(messages).to.deep.equal([
			'nw~s~440~ONLINE~seit 12 Tagen~1',
			'nw~c~440~0~Download~248~Mbit/s',
			'nw~c~440~1~Upload~47~Mbit/s',
			'nw~d~440~Geräte online~37',
		]);
	});

	it('shows offline and no state at all', () => {
		const offline = networkMessages(buildNetworkPage('N', CONFIG, () => false));
		expect(offline[0]).to.equal('nw~s~440~OFFLINE~~0');
		expect(networkMessages(buildNetworkPage('N', {}, () => null))[0]).to.equal('nw~s~440~~~2');
	});

	it('makes a square code that fits the card', () => {
		const code = wifiCode('Gaeste', 'geheim12345');
		expect(code?.length).to.be.at.most(MAX_QR_MODULES);
		expect(code?.every(row => row.length === code.length)).to.equal(true);
		expect(wifiCode('', 'x')).to.equal(undefined);
		expect(wifiCode('Offen', '')).to.not.equal(undefined);
	});

	const WITH_CODE = { ...CONFIG, ssid: 'Gaeste', password: 'geheim12345' };

	it('shows the guest network as a dark card', () => {
		const messages = networkMessages(buildNetworkPage('N', WITH_CODE, get));
		expect(messages[0]).to.equal('nw~s~264~ONLINE~seit 12 Tagen~1');
		expect(messages[4]).to.equal('nw~k~GAST-WLAN~Gaeste~Tippen für QR-Code');
		expect(messages).to.have.length(5);
	});

	it('draws the big code with the bits at a fixed place', () => {
		const page = buildNetworkPage('N', WITH_CODE, get);
		const messages = networkMessages(page, true);
		expect(messages[0]).to.equal('nw~z~Gaeste~Scannen zum Verbinden~Tippen schließt');
		const size = page.qr?.length ?? 0;
		const rows = messages.slice(1);
		expect(rows).to.have.length(size);
		for (const row of rows) {
			expect(row.lastIndexOf('~') + 1).to.equal(19);
			expect(row.slice(19)).to.match(/^[01]+$/);
			expect(row.length).to.equal(19 + size);
		}
	});

	it('keeps the big code inside its field, also short ones', () => {
		for (const password of ['', 'x', 'x'.repeat(40)]) {
			const page = buildNetworkPage('N', { ssid: 'A', password }, get);
			const [, left, top, scale] = /nw~r~(\d+)~(\d+)~(\d+)~/.exec(networkMessages(page, true)[1]) ?? [];
			const size = page.qr?.length ?? 0;
			expect(Number(scale)).to.be.within(1, 9);
			expect(Number(left)).to.be.at.least(20);
			expect(Number(left) + size * Number(scale)).to.be.at.most(260);
			expect(Number(top) + size * Number(scale)).to.be.at.most(304);
		}
	});

	it('opens the big code on the card and closes it with any tap', () => {
		const page = buildNetworkPage('N', WITH_CODE, get);
		expect(networkTapAt(page, false, 30, 30)).to.equal('back');
		expect(networkTapAt(page, false, 350, 150)).to.equal('qr');
		expect(networkTapAt(page, false, 100, 150)).to.equal(undefined);
		expect(networkTapAt(page, true, 100, 150)).to.equal('qr');
		expect(networkTapAt(page, true, 30, 30)).to.equal('back');
		expect(networkTapAt(buildNetworkPage('N', CONFIG, get), false, 350, 150)).to.equal(undefined);
	});

	it('wants attention when offline', () => {
		expect(networkStatus(CONFIG, () => false)).to.deep.equal({ status: 'offline', attention: true });
		expect(networkStatus(CONFIG, () => true)).to.deep.equal({ status: 'online', attention: false });
		expect(networkStatus(undefined, () => true)).to.deep.equal({ status: 'Netzwerk', attention: false });
	});

	it('lists the datapoints and builds the header', () => {
		expect(networkIds(CONFIG)).to.deep.equal(['on', 'since', 'down', 'up', 'dev']);
		expect(networkHeaderMessage(buildNetworkPage('NETZWERK', {}, get))).to.equal('rm~hdr~NETZWERK~');
	});
});
