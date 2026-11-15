import { expect } from 'chai';
import { brokerFromInstance, brokerSource, describeInstance, instanceProblem, needsPassword } from './broker';
import { setLanguage } from './i18n';

describe('broker', () => {
	beforeEach(() => setLanguage('de'));

	it('keeps the URL for settings from before the choice', () => {
		expect(brokerSource(undefined)).to.equal('external');
		expect(brokerSource('external')).to.equal('external');
		expect(brokerSource('adapter')).to.equal('adapter');
	});

	it('connects to a broker instance on the same host locally', () => {
		expect(
			brokerFromInstance(
				{ id: 'mqtt.0', type: 'server', bind: '0.0.0.0', port: 1883, user: 'u', pass: 'p' },
				true,
				['192.168.1.5'],
			),
		).to.deep.equal({ url: 'mqtt://127.0.0.1:1883', user: 'u', password: 'p', selfSigned: false });
	});

	it('uses the address of the other host, or the bound address', () => {
		expect(
			brokerFromInstance({ id: 'mqtt.0', type: 'server', bind: '0.0.0.0', port: '1884' }, false, [
				'127.0.0.1',
				'fe80::1',
				'192.168.1.6',
			]).url,
		).to.equal('mqtt://192.168.1.6:1884');
		expect(brokerFromInstance({ id: 'mqtt.0', type: 'server', bind: '192.168.1.7' }, true, []).url).to.equal(
			'mqtt://192.168.1.7:1883',
		);
	});

	it('takes SSL and its own certificate into account', () => {
		const target = brokerFromInstance({ id: 'mqtt.0', type: 'server', ssl: true, port: 8883 }, true, []);
		expect(target.url).to.equal('mqtts://127.0.0.1:8883');
		expect(target.selfSigned).to.equal(true);
	});

	it('follows a client instance to its broker', () => {
		expect(
			brokerFromInstance(
				{ id: 'mqtt.1', type: 'client', url: '10.0.0.2', port: 1883, user: 'x', pass: 'y' },
				true,
				[],
			),
		).to.deep.equal({ url: 'mqtt://10.0.0.2:1883', user: 'x', password: 'y', selfSigned: false });
	});

	it('asks for the password only when the instance has a login', () => {
		expect(needsPassword({ id: 'mqtt.0', user: 'test1234' })).to.equal(true);
		expect(needsPassword({ id: 'mqtt.0', user: '' })).to.equal(false);
		expect(needsPassword(undefined)).to.equal(false);
	});

	it('describes instances and their problems', () => {
		expect(describeInstance({ id: 'mqtt.0', type: 'server', port: 1883 })).to.equal('mqtt.0: Broker auf Port 1883');
		expect(describeInstance({ id: 'mqtt.1', type: 'client', url: '10.0.0.2' })).to.equal(
			'mqtt.1: Client, verbunden mit 10.0.0.2:1883',
		);
		expect(instanceProblem(undefined)).to.match(/gibt es nicht/);
		expect(instanceProblem({ id: 'mqtt.0', enabled: false })).to.match(/ausgeschaltet/);
		expect(instanceProblem({ id: 'mqtt.0', enabled: true })).to.equal(undefined);
	});
});
