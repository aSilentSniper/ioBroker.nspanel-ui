import { expect } from 'chai';
import { demoShutterStep, DEMO_STATES, demoValues, isDevServer } from './demo';

describe('demo data', () => {
	it('drives a demo shutter step by step and stops at the target', () => {
		expect(demoShutterStep(50, 100)).to.equal(55);
		expect(demoShutterStep(50, 0)).to.equal(45);
		expect(demoShutterStep(98, 100)).to.equal(100);
		expect(demoShutterStep(60, 60)).to.equal(60);
	});

	it('recognizes the dev-server by the controller folder', () => {
		expect(
			isDevServer('/home/me/ioBroker.nspanel-ui/.dev-server/default/node_modules/iobroker.js-controller'),
		).to.equal(true);
		expect(isDevServer('C:\\x\\.dev-server\\default\\node_modules\\iobroker.js-controller')).to.equal(true);
		expect(isDevServer('/opt/iobroker/node_modules/iobroker.js-controller')).to.equal(false);
	});

	it('creates living values for existing demo datapoints', () => {
		const names = new Set(DEMO_STATES.map(state => state.name));
		for (const hour of [0, 6, 12, 18]) {
			const values = demoValues(new Date(2026, 9, 30, hour, 17, 5), true);
			for (const name of Object.keys(values)) {
				expect(names.has(name), name).to.equal(true);
			}
			expect(values.pv_leistung).to.be.at.least(0);
			expect(values.netz_leistung).to.equal(
				values.haus_leistung + values.wallbox_leistung + values.batterie_leistung - values.pv_leistung,
			);
		}
		expect(demoValues(new Date(), false).wallbox_leistung).to.equal(0);
	});
});
