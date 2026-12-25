import { expect } from 'chai';
import {
	boxesHeaderMessage,
	boxesMessages,
	buildEnergyPage,
	buildWallboxPage,
	energyIds,
	energyStatus,
	wallboxIds,
	wallboxStateOf,
	wallboxStatus,
	wallboxToggle,
} from './powerpage';

type Values = Record<string, ioBroker.StateValue>;
const getter = (values: Values) => (id: string) => values[id];

describe('energy page', () => {
	const config = {
		gridId: 'grid',
		phases: [{ id: 'p1' }, { id: 'p2', name: 'Küche' }, { id: 'p3' }],
		phaseMax: 1000,
		todayId: 'today',
		price: 0.32,
	};
	const values: Values = { grid: 1284, p1: 612, p2: 418, p3: 254, today: 9.6 };

	it('lists its datapoints', () => {
		expect(energyIds(config)).to.have.members(['grid', 'p1', 'p2', 'p3', 'today']);
		expect(energyIds(undefined)).to.deep.equal([]);
	});

	it('shows grid power, phases and today like the design', () => {
		const page = buildEnergyPage(config, getter(values));
		expect(page.boxes[0]).to.include({ kind: 'hero', label: 'NETZBEZUG JETZT', value: '1.284', unit: 'W' });
		const big = (watts: number): unknown => buildEnergyPage({ gridId: 'g' }, () => watts).boxes[0];
		expect(big(9999)).to.include({ value: '9.999', unit: 'W' });
		expect(big(10000)).to.include({ value: '10,0', unit: 'kW' });
		expect(big(-11040)).to.include({ label: 'EINSPEISUNG JETZT', value: '11,0', unit: 'kW' });
		const rows = page.boxes.filter(box => box.kind === 'row');
		expect(rows).to.have.length(3);
		expect(rows[0]).to.include({ label: 'L1', text: '612 W', percent: 61 });
		expect(rows[1]).to.include({ label: 'Küche', percent: 42 });
		const cards = page.boxes.filter(box => box.kind === 'card' && box.label !== '');
		expect(cards.map(card => (card.kind === 'card' ? card.value : ''))).to.deep.equal(['9,6 kWh', 'ca. 3,07 EUR']);
	});

	it('shows feed-in as positive value with its own title', () => {
		const page = buildEnergyPage(config, getter({ ...values, grid: -2500 }));
		expect(page.boxes[0]).to.include({ label: 'EINSPEISUNG JETZT', value: '2.500' });
		expect(energyStatus(config, getter({ grid: -2500 })).status).to.equal('Einspeisung 2.500 W');
		expect(energyStatus(config, getter({ grid: 80 })).status).to.equal('Bezug 80 W');
	});

	it('fills the width when there are no phases and no bottom cards', () => {
		const page = buildEnergyPage({ gridId: 'grid' }, getter(values));
		expect(page.boxes).to.have.length(1);
		expect(page.boxes[0]).to.include({ w: 440, h: 240 });
		expect(energyStatus({ gridId: 'grid' }, getter({})).status).to.equal('keine Daten');
	});

	it('takes the cost datapoint before price * today', () => {
		const page = buildEnergyPage({ ...config, costId: 'cost' }, getter({ ...values, cost: 1.5 }));
		const cost = page.boxes.find(box => box.kind === 'card' && box.label === 'Kosten heute');
		expect(cost).to.include({ value: 'ca. 1,50 EUR' });
	});

	it('writes short messages', () => {
		const messages = boxesMessages(buildEnergyPage(config, getter(values)));
		expect(messages[0]).to.equal('fp~clr');
		expect(messages[1]).to.equal('bx~h~20~64~220~158~2~NETZBEZUG JETZT~1.284~W~24');
		for (const message of messages) {
			expect(message.length).to.be.below(80);
		}
		expect(boxesHeaderMessage({ title: 'ENERGIE', chip: '', boxes: [] })).to.equal('rm~hdr~ENERGIE~');
	});
});

describe('wallbox page', () => {
	const config = {
		powerId: 'power',
		chargingId: 'charging',
		connectedId: 'connected',
		energyId: 'kwh',
		durationId: 'minutes',
		enableId: 'enable',
	};
	const values: Values = { power: 7400, charging: true, connected: true, kwh: 12.8, minutes: 102, enable: true };

	it('lists its datapoints', () => {
		expect(wallboxIds(config)).to.have.length(6);
	});

	it('shows the charging state like the design', () => {
		const page = buildWallboxPage(config, getter(values));
		expect(page.chip).to.equal('Verbunden');
		expect(page.boxes[0]).to.include({ kind: 'hero', label: 'LÄDT', value: '7,4', unit: 'kW', role: 1 });
		const cards = page.boxes.filter(box => box.kind === 'card');
		expect(cards.map(card => (card.kind === 'card' ? card.value : ''))).to.deep.equal(['12,8 kWh', '1:42 h']);
		expect(page.boxes[page.boxes.length - 1]).to.include({ kind: 'button', label: 'LADEN STOPPEN' });
		expect(page.button).to.deep.equal([20, 240, 440, 64]);
	});

	it('knows idle and unplugged', () => {
		const idle = buildWallboxPage(config, getter({ ...values, power: 0, charging: false, enable: false }));
		expect(idle.boxes[0]).to.include({ label: 'BEREIT', value: '0,0' });
		expect(idle.boxes[idle.boxes.length - 1]).to.include({ label: 'LADEN STARTEN' });
		const away = buildWallboxPage(config, getter({ ...values, power: 0, charging: false, connected: false }));
		expect(away.boxes[0]).to.include({ label: 'NICHT VERBUNDEN', role: 4 });
		expect(away.chip).to.equal('Kein Auto');
	});

	it('guesses charging from the power without a charging datapoint', () => {
		expect(wallboxStatus({ powerId: 'power' }, getter({ power: 11000 }))).to.deep.equal({
			status: 'lädt 11,0 kW',
			attention: true,
		});
		expect(wallboxStatus({ powerId: 'power' }, getter({ power: 3 })).status).to.equal('kein Auto');
		expect(wallboxStatus({ powerId: 'p', powerUnit: 'kW' }, getter({ p: 3.6 })).status).to.equal('lädt 3,6 kW');
	});

	it('reads the duration in seconds and hides what is not set', () => {
		const page = buildWallboxPage(
			{ powerId: 'power', durationId: 'd', durationUnit: 's' },
			getter({ power: 0, d: 3725 }),
		);
		const card = page.boxes.find(box => box.kind === 'card');
		expect(card).to.include({ value: '1:02 h', w: 150 });
		expect(page.button).to.equal(undefined);
		expect(page.boxes[0]).to.include({ h: 240 });
	});

	it('reads the state of a Weidmüller AC SMART', () => {
		const own = { powerId: 'power', stateId: 's', stateMap: 'weidmueller' as const, energyId: 'e' };
		const label = (s: number): unknown => {
			const box = buildWallboxPage(own, getter({ s, power: 0 })).boxes[0];
			return box.kind === 'hero' && box.label;
		};
		expect([0, 3, 5, 11, 12, 13, 14, 15].map(label)).to.deep.equal([
			'NICHT VERBUNDEN',
			'FREIGABE FEHLT',
			'BEREIT',
			'LÄDT',
			'PAUSIERT',
			'NICHT VERBUNDEN',
			'FEHLER',
			'FEHLER',
		]);
		expect(wallboxIds(own)).to.include('s');
		expect(wallboxStatus(own, getter({ s: 15 }))).to.deep.equal({ status: 'Fehler', attention: true });
		// an unknown value falls back to the power
		expect(wallboxStatus(own, getter({ s: 99, power: 11000 })).status).to.equal('lädt 11,0 kW');
		const page = buildWallboxPage({ ...own, energyUnit: 'Wh' }, getter({ s: 11, power: 1, e: 51989 }));
		expect(page.boxes.find(box => box.kind === 'card')).to.include({ value: '52,0 kWh' });
	});

	it('reads letters and own values', () => {
		expect(['A', 'B1', 'c2', 67, '69', '', 'x'].map(v => wallboxStateOf({ stateMap: 'iec' }, v))).to.deep.equal([
			'none',
			'ready',
			'charging',
			'charging',
			'error',
			undefined,
			undefined,
		]);
		const own = { chargingValues: '3, 4', connectedValues: '2', errorValues: '9' };
		expect([1, 2, 4, 9].map(v => wallboxStateOf(own, v))).to.deep.equal(['none', 'ready', 'charging', 'error']);
	});

	it('the button switches charging on and off', () => {
		expect(wallboxToggle(config, getter({ enable: 0 }))).to.deep.equal([{ id: 'enable', value: 1 }]);
		expect(wallboxToggle({ ...config, enableValue: 16 }, getter({ enable: 0 }))[0].value).to.equal(16);
		expect(wallboxToggle({ ...config, enableValue: 16 }, getter({ enable: 16 }))[0].value).to.equal(0);
		expect(wallboxToggle(config, getter(values))).to.deep.equal([{ id: 'enable', value: false }]);
		expect(wallboxToggle(config, getter({ enable: false }))).to.deep.equal([{ id: 'enable', value: true }]);
		expect(wallboxToggle({ powerId: 'power' }, getter({}))).to.deep.equal([]);
	});
});
