import { expect } from 'chai';
import { setLanguage } from './i18n';
import {
	adapterStatus,
	availableUpdates,
	updatesToReport,
	latestTasmota,
	tasmotaUpgradeCommand,
	tasmotaVersion,
	isLifeSign,
	PANEL_ANSWER_MS,
	PANEL_SETTLE_MS,
	PANEL_SILENCE_MS,
	startWatch,
	watchSeen,
	watchTick,
	buttonGesture,
	immediateButtonsCommand,
	setupGuideUrl,
	oneShotClear,
	panelSteps,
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
			'tele/nsp/INFO1',
			'tele/nsp/INFO2',
			'tele/nsp/SENSOR',
			'stat/nsp/STATUS2',
			'stat/nsp/STATUS5',
			'stat/nsp/POWER1',
			'stat/nsp/POWER2',
		]);
	});

	it('asks for address and versions', () => {
		expect(statusRequests('nsp').map(command => command.topic)).to.deep.equal([
			'cmnd/nsp/STATUS',
			'cmnd/nsp/STATUS',
			'cmnd/nsp/NspInfo',
		]);
	});

	it('trusts only "Offline" in the last will, an old "Online" of the broker is checked by asking', () => {
		expect(parseStatusMessage('tele/nsp/LWT', 'Online', 'nsp')).to.deep.equal({});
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

	it('overwrites repeated commands with something harmless', () => {
		expect(oneShotClear('cmnd/nsp/Buzzer')).to.equal('0');
		expect(oneShotClear('cmnd/nsp/Restart')).to.equal('');
	});

	it('links the setup guide in the language of the admin', () => {
		setLanguage('de');
		expect(setupGuideUrl()).to.match(/\/docs\/de\/Einrichtung\.md$/);
		setLanguage('en');
		expect(setupGuideUrl()).to.match(/\/docs\/en\/Setup\.md$/);
		setLanguage('de');
	});

	describe('panelSteps', () => {
		const states = (...args: Parameters<typeof panelSteps>): string[] => panelSteps(...args).map(s => s.state);

		it('leads from the topic to the display software', () => {
			expect(states('', { online: false }, '0.8.0')).to.deep.equal(['bad', 'wait', 'wait', 'wait']);
			expect(states('flur', { online: false }, '0.8.0')).to.deep.equal(['ok', 'bad', 'wait', 'wait']);
			expect(states('flur', { online: true }, '0.8.0')).to.deep.equal(['ok', 'ok', 'bad', 'wait']);
			expect(states('flur', { online: true, driver: '0.1.8' }, '0.8.0')).to.deep.equal(['ok', 'ok', 'ok', 'bad']);
		});

		it('is silent for a panel that was set up, and until the state was read', () => {
			expect(states('flur', { online: false, driver: '0.1.8', tft: '0.8.0' }, '0.8.0')).to.deep.equal([]);
			expect(states('flur', undefined, '0.8.0')).to.deep.equal([]);
			expect(states('flur', { driver: undefined }, '0.8.0')).to.deep.equal([]);
		});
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

	describe('watching the panel', () => {
		const T0 = 1_000_000;
		it('ignores the last will as a sign of life', () => {
			expect(isLifeSign('tele/flur/LWT', 'flur')).to.equal(false);
			expect(isLifeSign('stat/flur/RESULT', 'flur')).to.equal(true);
			expect(isLifeSign('tele/flur/STATE', 'flur')).to.equal(true);
			expect(isLifeSign('stat/bad/RESULT', 'flur')).to.equal(false);
		});
		it('ignores what the broker repeats right after subscribing', () => {
			const watch = startWatch(T0);
			expect(watchSeen(watch, T0 + 100).alive).to.equal(false);
			expect(watchSeen(watch, T0 + PANEL_SETTLE_MS).alive).to.equal(true);
		});
		it('asks right after the settle time, then marks offline without an answer', () => {
			let watch = startWatch(T0);
			expect(watchTick(watch, T0 + 1000).action).to.equal('none');
			let step = watchTick(watch, T0 + PANEL_SETTLE_MS);
			expect(step.action).to.equal('ask');
			watch = step.watch;
			expect(watchTick(watch, T0 + PANEL_SETTLE_MS + 5000).action).to.equal('none');
			step = watchTick(watch, T0 + PANEL_SETTLE_MS + PANEL_ANSWER_MS);
			expect(step.action).to.equal('offline');
			// asks again only after another silence
			expect(watchTick(step.watch, T0 + PANEL_SETTLE_MS + PANEL_ANSWER_MS + 1000).action).to.equal('none');
			expect(watchTick(step.watch, T0 + PANEL_SETTLE_MS + PANEL_ANSWER_MS + PANEL_SILENCE_MS).action).to.equal(
				'ask',
			);
		});
		it('stays online while the panel talks, an answer ends the question', () => {
			const asked = watchTick(startWatch(T0), T0 + PANEL_SETTLE_MS).watch;
			const seen = watchSeen(asked, T0 + PANEL_SETTLE_MS + 2000);
			expect(seen.alive).to.equal(true);
			expect(seen.watch.askedAt).to.equal(undefined);
			expect(watchTick(seen.watch, T0 + PANEL_SETTLE_MS + PANEL_ANSWER_MS + 1000).action).to.equal('none');
			expect(watchTick(seen.watch, T0 + PANEL_SETTLE_MS + 2000 + PANEL_SILENCE_MS).action).to.equal('ask');
		});
	});

	describe('Tasmota version', () => {
		it('reads the version without the build', () => {
			expect(tasmotaVersion('16.0.0.1(6b62acc-nspanel)')).to.equal('16.0.0.1');
			expect(tasmotaVersion('v15.0.1')).to.equal('15.0.1');
			expect(tasmotaVersion(undefined)).to.equal(undefined);
			expect(latestTasmota({ tag_name: 'v15.0.1', name: 'Tasmota v15.0.1 Sharon' })).to.equal('15.0.1');
			expect(latestTasmota({ message: 'API rate limit exceeded' })).to.equal(undefined);
		});
		it('reads it from INFO1 and STATUS 2', () => {
			expect(
				parseStatusMessage(
					'tele/nsp/INFO1',
					'{"Info1":{"Module":"NSPanel","Version":"14.3.0(nspanel)"}}',
					'nsp',
				),
			).to.deep.equal({ tasmota: '14.3.0' });
			expect(
				parseStatusMessage('stat/nsp/STATUS2', '{"StatusFWR":{"Version":"15.0.1(release-nspanel)"}}', 'nsp'),
			).to.deep.equal({ tasmota: '15.0.1' });
		});
		it('lets Tasmota fetch the update itself', () => {
			expect(tasmotaUpgradeCommand('nsp')).to.deep.equal({ topic: 'cmnd/nsp/Upgrade', payload: '1' });
		});
	});

	describe('available updates', () => {
		const shipped = { tft: '0.4.0', driver: '0.1.2', tasmota: '15.0.1' };
		it('lists what is newer, for online panels only', () => {
			expect(
				availableUpdates(
					[
						{ id: 'a', name: 'Flur', tft: '0.3.0', driver: '0.1.2', tasmota: '14.3.0', online: true },
						{ id: 'b', name: 'Bad', tft: '0.3.0', driver: '0.1.2', tasmota: '15.0.1', online: false },
					],
					shipped,
				),
			).to.deep.equal([
				{ id: 'a', name: 'Flur', what: 'tft' },
				{ id: 'a', name: 'Flur', what: 'tasmota' },
			]);
		});
		it('takes a development build newer than the release as current, and skips the simulator', () => {
			expect(
				availableUpdates(
					[
						{ id: 'a', name: 'Flur', tft: '0.4.0', driver: '0.1.2', tasmota: '16.0.0.1', online: true },
						{ id: 's', name: 'SIM', tft: '0.3.0', driver: 'bridge-0.1', online: true },
					],
					shipped,
				),
			).to.deep.equal([]);
		});
		it('says nothing while a version is unknown', () => {
			expect(availableUpdates([{ id: 'a', name: 'Flur', online: true }], shipped)).to.deep.equal([]);
			expect(availableUpdates([{ id: 'a', name: 'Flur', tasmota: '14.0.0', online: true }], {})).to.deep.equal(
				[],
			);
		});
		it('reports each update once and takes it back when it is installed', () => {
			const old = { id: 'a', name: 'Flur', tft: '0.3.0', driver: '0.1.2', tasmota: '15.0.1', online: true };
			const reported = updatesToReport({}, [old], shipped);
			expect(reported).to.deep.equal({ 'a:tft': '0.4.0' });
			expect(updatesToReport(reported, [old], shipped)).to.deep.equal(reported);
			// nothing known at the start, or offline: as before
			expect(updatesToReport(reported, [{ id: 'a', name: 'Flur', online: true }], shipped)).to.deep.equal(
				reported,
			);
			expect(updatesToReport(reported, [{ ...old, online: false }], shipped)).to.deep.equal(reported);
			expect(updatesToReport({ 'a:tasmota': '15.0.1' }, [old], { tft: '0.3.0' })).to.deep.equal({
				'a:tasmota': '15.0.1',
			});
			expect(updatesToReport(reported, [{ ...old, tft: '0.4.0' }], shipped)).to.deep.equal({});
			expect(updatesToReport(reported, [old], { ...shipped, tft: '0.5.0' })).to.deep.equal({ 'a:tft': '0.5.0' });
			// panel deleted
			expect(updatesToReport(reported, [], shipped)).to.deep.equal({});
		});
	});
});
