import { expect } from 'chai';
import { buttonRelay, deviceTopics, parseDeviceMessage, relayCommand } from './device';

describe('device', () => {
	it('lists the topics', () => {
		expect(deviceTopics('nsp')).to.deep.equal([
			'stat/nsp/RESULT',
			'tele/nsp/STATE',
			'stat/nsp/POWER1',
			'stat/nsp/POWER2',
		]);
	});

	it('builds the relay command', () => {
		expect(relayCommand('nsp', 2, true)).to.deep.equal({ topic: 'cmnd/nsp/POWER2', payload: 'ON' });
		expect(relayCommand('nsp', 1, false).payload).to.equal('OFF');
		expect(relayCommand('nsp', 1, 'toggle').payload).to.equal('TOGGLE');
	});

	it('couples a button to a relay', () => {
		expect(buttonRelay('1', 'single', 'single')).to.equal(1);
		expect(buttonRelay('2', undefined, 'single')).to.equal(2);
		expect(buttonRelay('1', 'long', 'single')).to.equal(undefined);
		expect(buttonRelay('none', 'single', 'single')).to.equal(undefined);
		expect(buttonRelay(undefined, 'single', 'single')).to.equal(undefined);
		expect(buttonRelay('3', 'single', 'single')).to.equal(undefined);
	});

	it('reads a relay from POWERn', () => {
		expect(parseDeviceMessage('stat/nsp/POWER1', 'ON', 'nsp')).to.deep.equal([
			{ kind: 'relay', index: 1, on: true },
		]);
		expect(parseDeviceMessage('stat/nsp/POWER2', 'off', 'nsp')).to.deep.equal([
			{ kind: 'relay', index: 2, on: false },
		]);
		expect(parseDeviceMessage('stat/nsp/POWER3', 'ON', 'nsp')).to.deep.equal([]);
	});

	it('reads relays and buttons from RESULT and STATE', () => {
		expect(parseDeviceMessage('stat/nsp/RESULT', '{"POWER1":"ON"}', 'nsp')).to.deep.equal([
			{ kind: 'relay', index: 1, on: true },
		]);
		expect(parseDeviceMessage('stat/nsp/RESULT', '{"Button2":{"Action":"DOUBLE"}}', 'nsp')).to.deep.equal([
			{ kind: 'button', index: 2, action: 'double' },
		]);
		expect(parseDeviceMessage('stat/nsp/RESULT', '{"Button1":{"Action":"HOLD"}}', 'nsp')).to.deep.equal([
			{ kind: 'button', index: 1, action: 'long' },
		]);
		expect(
			parseDeviceMessage('tele/nsp/STATE', '{"Uptime":"0T00:00:09","POWER1":"OFF","POWER2":"ON"}', 'nsp'),
		).to.deep.equal([
			{ kind: 'relay', index: 1, on: false },
			{ kind: 'relay', index: 2, on: true },
		]);
	});

	it('ignores everything else', () => {
		expect(parseDeviceMessage('stat/nsp/RESULT', '{"Button1":{"Action":"CLEAR"}}', 'nsp')).to.deep.equal([]);
		expect(parseDeviceMessage('stat/nsp/RESULT', 'no json', 'nsp')).to.deep.equal([]);
		expect(parseDeviceMessage('tele/nsp/RESULT', '{"POWER1":"ON"}', 'nsp')).to.deep.equal([]);
		expect(parseDeviceMessage('stat/other/POWER1', 'ON', 'nsp')).to.deep.equal([]);
	});
});
