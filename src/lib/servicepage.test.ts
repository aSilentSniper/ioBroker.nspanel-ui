import { expect } from 'chai';
import { serviceHeaderMessage, serviceMessages, serviceTapAt, type ServicePage } from './servicepage';

const PAGE: ServicePage = {
	title: 'SERVICE',
	tft: '0.2.0',
	driver: '0.1.2',
	shipped: '0.2.0',
	ip: '10.169.40.60',
	rssi: '-58',
	relays: [true, false],
};

describe('service page', () => {
	it('builds the header with the lock', () => {
		expect(serviceHeaderMessage(PAGE)).to.equal('rm~hdr~SERVICE~SPERREN');
	});

	it('builds one message per tile', () => {
		expect(serviceMessages(PAGE)).to.deep.equal([
			'sv~c~0~TFT-UPDATE~v0.2.0~aktuell · Tippen~0',
			'sv~i~1~PANEL-INFO~TFT 0.2.0~Treiber 0.1.2~IP 10.169.40.60~WLAN -58 dBm',
			'sv~r~2~RELAIS~R1~AN~R2~AUS',
			'sv~k~3~NEU STARTEN~mit Rückfrage~0',
		]);
	});

	it('marks a waiting update and asks for the second tap', () => {
		expect(serviceMessages({ ...PAGE, tft: '0.1.0' })[0]).to.equal('sv~c~0~TFT-UPDATE~v0.2.0~bereit · Tippen~1');
		expect(serviceMessages({ ...PAGE, confirm: 'update' })[0]).to.contain('Nochmal tippen');
		expect(serviceMessages({ ...PAGE, confirm: 'restart' })[3]).to.equal('sv~k~3~NEU STARTEN~Nochmal tippen~1');
	});

	it('knows what a tap hits', () => {
		expect(serviceTapAt(30, 30)).to.deep.equal({ kind: 'back' });
		expect(serviceTapAt(400, 30)).to.deep.equal({ kind: 'lock' });
		expect(serviceTapAt(200, 30)).to.equal(undefined);
		expect(serviceTapAt(100, 120)).to.deep.equal({ kind: 'action', action: 'update' });
		expect(serviceTapAt(350, 250)).to.deep.equal({ kind: 'action', action: 'restart' });
		expect(serviceTapAt(100, 220)).to.deep.equal({ kind: 'action', action: 'relay1' });
		expect(serviceTapAt(100, 280)).to.deep.equal({ kind: 'action', action: 'relay2' });
	});

	it('ignores the rest', () => {
		expect(serviceTapAt(350, 120)).to.equal(undefined);
		expect(serviceTapAt(238, 120)).to.equal(undefined);
		expect(serviceTapAt(10, 120)).to.equal(undefined);
	});
});
