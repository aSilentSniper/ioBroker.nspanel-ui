import { expect } from 'chai';
import {
	adapterStatus,
	buttonGesture,
	immediateButtonsCommand,
	setupSteps,
	stillConfirmed,
	updateAction,
	buttonRelay,
	deviceTopics,
	parseDeviceMessage,
	parseStatusMessage,
	relayCommand,
	statusRequests,
	updateProgress,
} from './device';

describe('device', () => {
	it('lists the topics', () => {
		expect(deviceTopics('nsp')).to.deep.equal([
			'stat/nsp/RESULT',
			'tele/nsp/STATE',
			'tele/nsp/INFO2',
			'tele/nsp/SENSOR',
			'stat/nsp/STATUS5',
			'stat/nsp/POWER1',
			'stat/nsp/POWER2',
		]);
	});

	it('asks for address and versions', () => {
		expect(statusRequests('nsp').map(command => command.topic)).to.deep.equal([
			'cmnd/nsp/STATUS',
			'cmnd/nsp/NspInfo',
		]);
	});

	it('reads the online state from the last will', () => {
		expect(parseStatusMessage('tele/nsp/LWT', 'Online', 'nsp')).to.deep.equal({ online: true });
		expect(parseStatusMessage('tele/nsp/LWT', 'Offline', 'nsp')).to.deep.equal({ online: false });
		expect(parseStatusMessage('tele/other/LWT', 'Online', 'nsp')).to.deep.equal({});
	});

	it('reads the signal strength', () => {
		expect(parseStatusMessage('tele/nsp/STATE', '{"Wifi":{"Signal":-58}}', 'nsp')).to.deep.equal({ rssi: -58 });
	});

	it('reads the address from both status messages', () => {
		const info = '{"Info2":{"Hostname":"nsp","IPAddress":"192.168.2.40"}}';
		const status = '{"StatusNET":{"IPAddress":"192.168.2.41"}}';
		expect(parseStatusMessage('tele/nsp/INFO2', info, 'nsp')).to.deep.equal({ ip: '192.168.2.40' });
		expect(parseStatusMessage('stat/nsp/STATUS5', status, 'nsp')).to.deep.equal({ ip: '192.168.2.41' });
	});

	it('turns the status of an update into a progress', () => {
		expect(updateProgress('')).to.equal(undefined);
		expect(updateProgress(undefined)).to.equal(undefined);
		expect(updateProgress('Treiber wird geladen')).to.deep.equal({
			state: 'running',
			label: 'Treiber wird geladen',
		});
		expect(updateProgress('45 %')).to.deep.equal({
			state: 'running',
			label: 'Display wird aktualisiert',
			percent: 45,
		});
		expect(updateProgress('fertig')).to.deep.equal({ state: 'done', label: 'Update fertig', percent: 100 });
		expect(updateProgress('Fehler: Timeout')?.state).to.equal('error');
	});

	it('reads versions and update progress of the driver', () => {
		const info = '{"NspInfo":{"ver":"0.1.2","model":"NX4832F035_011C","tft":"","queue":0}}';
		expect(parseStatusMessage('stat/nsp/RESULT', info, 'nsp')).to.deep.equal({
			driver: '0.1.2',
			model: 'NX4832F035_011C',
		});
		const flash = (body: string): unknown => parseStatusMessage('tele/nsp/RESULT', `{"NspFlash":${body}}`, 'nsp');
		expect(flash('{"percent":45}')).to.deep.equal({ flash: '45 %' });
		expect(flash('{"done":true}')).to.deep.equal({ flash: 'fertig' });
		expect(flash('{"error":"Timeout"}')).to.deep.equal({ flash: 'Fehler: Timeout' });
	});

	it('ignores everything else', () => {
		expect(parseStatusMessage('tele/nsp/RESULT', 'no json', 'nsp')).to.deep.equal({});
		expect(parseStatusMessage('tele/nsp/RESULT', '{"NspRecv":"xy~p2~1~2"}', 'nsp')).to.deep.equal({});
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

	it('offers an update only when there is one, and says why not', () => {
		const panel = { have: '0.3.0', shipped: '0.3.0', online: true, simulator: false };
		expect(updateAction({ ...panel, have: '0.2.0' })).to.deep.equal({
			label: 'Aktualisieren',
			shipped: '0.3.0',
			current: false,
		});
		expect(updateAction(panel)).to.deep.equal({ label: 'Neu aufspielen', shipped: undefined, current: true });
		expect(updateAction({ ...panel, online: false }).reason).to.equal('Das Panel ist offline.');
		expect(updateAction({ ...panel, shipped: undefined }).reason).to.equal('Der Adapter bringt keine Datei mit.');
		expect(updateAction({ ...panel, have: '0.2.0', simulator: true })).to.deep.equal({
			label: 'Aktualisieren',
			reason: 'Im Simulator nicht möglich.',
		});
	});

	it('tells a stopped adapter from a lost broker', () => {
		expect(adapterStatus(undefined, null).text).to.equal('Status wird gelesen …');
		expect(adapterStatus(false, true)).to.deep.equal({ text: 'Adapter läuft nicht', tone: 'bad' });
		expect(adapterStatus(true, false)).to.deep.equal({ text: 'Broker getrennt', tone: 'bad' });
		expect(adapterStatus(true, true)).to.deep.equal({ text: 'Broker verbunden', tone: 'ok' });
		expect(adapterStatus(null, null)).to.deep.equal({ text: 'Status unbekannt', tone: '' });
	});

	describe('setupSteps', () => {
		const states = (steps: { state: string }[]): string[] => steps.map(step => step.state);
		it('waits while nothing was read', () => {
			expect(
				states(setupSteps(undefined, null, [{ id: 'flur', name: 'Flur', online: undefined }])),
			).to.deep.equal(['wait', 'wait', 'wait']);
		});
		it('says what to do with a missing step', () => {
			const steps = setupSteps(true, false, [{ id: 'flur', name: 'Flur', online: false }]);
			expect(states(steps)).to.deep.equal(['ok', 'bad', 'wait']);
			expect(steps[1].todo).to.include('URL');
			expect(steps[0].todo).to.equal(undefined);
		});
		it('checks every panel once the broker is there', () => {
			const steps = setupSteps(true, true, [
				{ id: 'flur', name: 'Flur', online: true },
				{ id: 'bad', name: 'Bad', online: false },
			]);
			expect(states(steps)).to.deep.equal(['ok', 'ok', 'ok', 'bad']);
			expect(steps[3].text).to.equal('Panel „Bad“ meldet sich');
		});
		it('lets a missing panel be confirmed as offline on purpose', () => {
			const steps = setupSteps(true, true, [
				{ id: 'flur', name: 'Flur', online: true },
				{ id: 'sim', name: 'SIM', online: false, confirmed: true },
			]);
			expect(states(steps)).to.deep.equal(['ok', 'ok', 'ok', 'skip']);
			expect(steps[3].panel).to.equal('sim');
			expect(steps[3].todo).to.equal(undefined);
		});
		it('ends a confirmation once the panel is online again', () => {
			expect(stillConfirmed(['sim', 'flur'], { flur: true, sim: false })).to.deep.equal(['sim']);
			expect(stillConfirmed(['sim'], {})).to.deep.equal(['sim']);
		});
		it('does not blame the broker when the adapter is stopped', () => {
			expect(states(setupSteps(false, null, [{ id: 'flur', name: 'Flur', online: false }]))).to.deep.equal([
				'bad',
				'wait',
				'wait',
			]);
		});
	});

	describe('immediate buttons', () => {
		it('react only to single presses', () => {
			expect(buttonGesture('double', true)).to.equal('single');
			expect(buttonGesture('double', false)).to.equal('double');
			expect(buttonGesture('', undefined)).to.equal('single');
		});
		it('switch Tasmota between waiting and acting at once', () => {
			expect(immediateButtonsCommand('flur', true)).to.deep.equal({
				topic: 'cmnd/flur/SetOption13',
				payload: '1',
			});
			expect(immediateButtonsCommand('flur', undefined)).to.deep.equal({
				topic: 'cmnd/flur/SetOption13',
				payload: '0',
			});
		});
	});
});
