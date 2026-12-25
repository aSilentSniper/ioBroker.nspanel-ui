import { expect } from 'chai';
import { demoValues } from './demo';
import { drawnTapAt, themeOf, type DrawnPage, type StateValue } from './draw';
import {
	buildEnergyView,
	energyFlow,
	energyMoves,
	historyIdOf,
	hoursOfDay,
	powerText,
	skyAt,
	sunHeight,
	type EnergyScene,
} from './energypage';
import { setLanguage } from './i18n';
import { DEMO_SOLAR_PAGE, parsePages, serializePages, type EnergyConfig, type EnergyView } from './pages';
import { paint } from './paint.test';
import { repaint } from './panel';
import { PanelRuntime } from './panel-runtime';
import { buildEnergyPage, energyIds, energyStatus } from './powerpage';

type Values = Record<string, StateValue>;
const FULL: EnergyConfig = {
	view: 'house',
	pvId: 'pv',
	batteryId: 'bat',
	socId: 'soc',
	gridId: 'grid',
	houseId: 'house',
	carId: 'car',
	pvTodayId: 'd1',
	todayId: 'd2',
	carTodayId: 'd3',
	feedTodayId: 'd4',
};
const DAYS: Values = { d1: 31.4, d2: 9.8, d3: 1.2, d4: 118.6 };
const SUN: Values = { ...DAYS, pv: 6420, house: 480, bat: 2140, soc: 72, car: 3200, grid: -600 };
const EVENING: Values = { ...DAYS, pv: 310, house: 920, bat: -610, soc: 64, car: 0, grid: 0 };
const NIGHT: Values = { ...DAYS, pv: 0, house: 340, bat: 0, soc: 10, car: 11000, grid: 11340 };
const MIXED: Values = { ...DAYS, pv: 900, house: 2200, bat: -800, soc: 100, car: 0, grid: 500 };
const VIEWS: EnergyView[] = ['house', 'flow', 'tiles'];
const THEME = themeOf();
const draw = (config: EnergyConfig, values: Values, scene: EnergyScene = {}): DrawnPage =>
	buildEnergyView(THEME, 'Energie', config, id => values[id], scene);
const texts = (page: DrawnPage): string[] =>
	page.groups
		.flat()
		.filter(message => message.startsWith('dr~t~'))
		.map(message => message.split('~').slice(10).join('~'));

describe('energy flow', () => {
	const flow = (config: EnergyConfig, values: Values): ReturnType<typeof energyFlow> =>
		energyFlow(config, id => values[id]);

	it('reads all powers and the share of the own energy', () => {
		expect(flow(FULL, SUN)).to.include({ pv: 6420, grid: -600, battery: 2140, soc: 72, car: 3200, house: 480 });
		expect(flow(FULL, SUN).autark).to.equal(100);
		expect(flow(FULL, NIGHT).autark).to.equal(0);
		expect(flow(FULL, MIXED).autark).to.equal(77);
		expect(flow({ ...FULL, pvId: '', batteryId: '' }, NIGHT).autark).to.equal(undefined);
	});

	it('works out the house when it has no datapoint', () => {
		for (const values of [SUN, EVENING, NIGHT]) {
			expect(flow({ ...FULL, houseId: undefined }, values).house).to.equal(values.house);
		}
		expect(flow({ ...FULL, houseId: undefined }, {}).house).to.equal(undefined);
	});

	it('a datapoint without a value is not taken for 0', () => {
		const counted = { ...FULL, houseId: undefined };
		for (const id of ['pv', 'bat', 'grid', 'car']) {
			const values = { ...SUN, [id]: null };
			expect(flow(counted, values).house, id).to.equal(undefined);
			expect(flow(counted, values).autark, id).to.equal(undefined);
			expect(texts(draw({ ...counted, view: 'tiles' }, values)), id).to.include('keine Daten');
		}
		// a measured house and the grid are enough for the share
		expect(flow(FULL, { ...SUN, pv: null, bat: null })).to.include({ house: 480, autark: 100 });
		expect(flow(FULL, { ...SUN, car: null }).autark).to.equal(undefined);
		expect(texts(draw({ ...FULL, view: 'tiles' }, { ...SUN, pv: 0 }))).to.include('ruht');
	});

	it('takes the car out of a consumption that includes it', () => {
		expect(flow({ ...FULL, houseWithCar: true }, { ...SUN, house: 3680 }).house).to.equal(480);
	});

	it('turns signs and reads kilowatts', () => {
		const turned = flow({ ...FULL, gridInvert: true, batteryInvert: true }, { ...SUN, grid: 600, bat: -2140 });
		expect(turned).to.include({ grid: -600, battery: 2140 });
		expect(flow({ ...FULL, powerUnit: 'kW' }, { pv: 6.42, grid: -0.6 })).to.include({ pv: 6420, grid: -600 });
		expect(energyStatus({ gridId: 'g', gridInvert: true, powerUnit: 'kW' }, () => 0.64).status).to.equal(
			'Einspeisung 640 W',
		);
	});

	it('takes power and state of the car from the wallbox page', () => {
		const wallbox = { powerId: 'w', stateId: 's', stateMap: 'iec' as const };
		const values: Values = { w: 7400, s: 'C' };
		expect(energyFlow({ ...FULL, carId: '' }, id => values[id], wallbox)).to.include({
			car: 7400,
			carState: 'charging',
		});
		const gone = draw({ ...FULL, carId: '' }, { ...EVENING, w: 0, s: 'A' }, { wallbox });
		expect(texts(gone)).to.include('kein Auto');
	});

	it('writes watts and kilowatts', () => {
		expect([undefined, 0, -640, 999.6, 11340].map(powerText)).to.deep.equal([
			'--',
			'0 W',
			'640 W',
			'1,0 kW',
			'11,3 kW',
		]);
	});
});

describe('energy page: sky and day', () => {
	it('follows the sun', () => {
		const at = (time: string): string => skyAt(new Date(time));
		expect(at('2026-12-21T11:00:00Z')).to.equal('day');
		expect(at('2026-12-21T15:30:00Z')).to.equal('dusk');
		expect(at('2026-12-21T18:00:00Z')).to.equal('night');
		expect(at('2026-06-21T18:00:00Z')).to.equal('day');
		expect(sunHeight(new Date('2026-06-21T11:20:00Z'), 51, 10)).to.be.closeTo(62.4, 0.5);
		expect(skyAt(new Date('2026-12-21T11:00:00Z'), { latitude: -33, longitude: 151 })).to.equal('night');
	});

	it('averages the hours of today', () => {
		const hours = hoursOfDay(
			[
				{ ts: 100, val: 10 },
				{ ts: 200, val: 20 },
				{ ts: 3_600_000 * 5, val: 7 },
				{ ts: -1, val: 99 },
				{ ts: 300, val: null },
			],
			0,
		);
		expect(hours).to.have.length(24);
		expect([hours[0], hours[1], hours[5]]).to.deep.equal([15, undefined, 7]);
	});

	it('only the tiles with a history adapter need it', () => {
		expect(historyIdOf({ ...FULL, view: 'tiles', history: 'history.0' })).to.equal('pv');
		expect(historyIdOf({ ...FULL, view: 'tiles' })).to.equal(undefined);
		expect(historyIdOf({ ...FULL, history: 'history.0' })).to.equal(undefined);
	});
});

describe('energy page: pictures', () => {
	const PARTS: Partial<EnergyConfig>[] = [
		{},
		{ batteryId: '', socId: '' },
		{ carId: '' },
		{ pvId: '' },
		{ batteryId: '', socId: '', carId: '' },
		{ pvId: '', batteryId: '', socId: '', carId: '' },
		{ pvId: '', batteryId: '', socId: '', carId: '', gridId: '' },
		{ socId: '' },
	];
	const hours = Array.from({ length: 24 }, (_, hour) => (hour > 6 && hour < 14 ? hour * 100 : undefined));

	it('stays in the visible area and shortens no text, in both languages', () => {
		for (const language of ['de', 'en']) {
			setLanguage(language);
			for (const view of VIEWS) {
				for (const parts of PARTS) {
					for (const values of [SUN, EVENING, NIGHT, MIXED, {}]) {
						const page = draw({ ...FULL, view, ...parts, history: 'history.0' }, values, {
							hours,
							step: 1,
						});
						for (const message of page.groups.flat().filter(entry => !entry.startsWith('dr~l~'))) {
							const [x, y, w, h] = message.split('~').slice(2, 6).map(Number);
							expect([x, y, w, h].every(Number.isInteger), message).to.equal(true);
							expect(w > 0 && h > 0, message).to.equal(true);
							expect(x >= 20 && x + w <= 460 && y >= 16 && y + h <= 304, message).to.equal(true);
						}
						for (const text of texts(page)) {
							expect(text, `${language} ${view}`).to.not.match(/\.$/);
						}
					}
				}
			}
		}
		setLanguage('de');
	});

	it('leaves nothing behind when only parts are drawn again', () => {
		for (const view of VIEWS) {
			for (const parts of PARTS) {
				const config = { ...FULL, view, ...parts };
				let last: DrawnPage | undefined;
				let screen: string[] = [];
				const steps: [Values, EnergyScene][] = [
					[SUN, { sky: 'day', step: 0 }],
					[SUN, { sky: 'day', step: 1 }],
					[EVENING, { sky: 'day', step: 2 }],
					[EVENING, { sky: 'dusk', step: 2 }],
					[NIGHT, { sky: 'night', step: 0 }],
					[MIXED, { sky: 'night', step: 1 }],
					[SUN, { sky: 'day', step: 2 }],
				];
				for (const [values, scene] of steps) {
					const page = draw(config, values, scene);
					const all = page.groups.map(group => group.join('\n'));
					if (last && last.groups.length === page.groups.length) {
						paint(
							repaint(
								last.groups.map(group => group.join('\n')),
								all,
							),
							screen,
						);
					} else {
						screen = paint(page.groups.flat());
					}
					const fresh = paint(page.groups.flat());
					const at = screen.findIndex((color, place) => color !== fresh[place]);
					expect(at, `${view} ${JSON.stringify(parts)} x ${at % 480} y ${Math.floor(at / 480)}`).to.equal(-1);
					last = page;
				}
			}
		}
	}).timeout(20000);

	it('moves only the pipes with every step', () => {
		for (const view of ['house', 'flow'] as const) {
			const [before, after] = [0, 1].map(step =>
				draw({ ...FULL, view }, SUN, { step }).groups.map(group => group.join('\n')),
			);
			const sent = repaint(before, after);
			expect(sent.length, view).to.be.within(1, 20);
			expect(sent.every(message => message.startsWith('dr~f~'))).to.equal(true);
		}
		expect(energyMoves({ view: 'flow' })).to.equal(true);
		expect(energyMoves({ view: 'flow', motion: false })).to.equal(false);
		expect(energyMoves({ view: 'tiles' })).to.equal(false);
		expect(energyMoves({})).to.equal(false);
	});

	it('the dashes run the way the power flows', () => {
		// middle of the dashes on the pipe between two places, after one step more
		const moved = (view: EnergyView, values: Values, from: number, to: number, y: number): number => {
			const dashes = (step: number): number[] =>
				draw({ ...FULL, view }, values, { step })
					.groups.flat()
					.map(message => message.split('~'))
					.filter(
						([, kind, x, top, w, , color]) =>
							kind === 'f' &&
							Number(color) === THEME.text &&
							Number(w) === 10 &&
							Number(x) >= from &&
							Number(x) < to &&
							Math.abs(Number(top) - y) < 6,
					)
					.map(([, , x]) => Number(x));
			for (let step = 0; step < 4; step++) {
				const [before, after] = [dashes(step), dashes(step + 1)];
				// they are 40 apart and go 10 at a time
				if (before.some(x => after.includes(x + 10))) {
					return 1;
				}
				if (before.some(x => after.includes(x - 10))) {
					return -1;
				}
			}
			throw new Error('no dash seen twice');
		};
		const [right, left] = [1, -1];
		// house: grid on the left, car on the right
		expect(moved('house', NIGHT, 78, 151, 238), 'from the grid').to.equal(right);
		expect(moved('house', SUN, 78, 151, 238), 'into the grid').to.equal(left);
		expect(moved('house', SUN, 314, 352, 238), 'into the car').to.equal(right);
		// flow: sun and grid on the left, storage and car on the right
		expect(moved('flow', SUN, 130, 170, 116), 'from the sun').to.equal(right);
		expect(moved('flow', NIGHT, 130, 170, 252), 'from the grid').to.equal(right);
		expect(moved('flow', SUN, 130, 170, 252), 'into the grid').to.equal(left);
		expect(moved('flow', SUN, 310, 352, 116), 'into the storage').to.equal(right);
		expect(moved('flow', EVENING, 310, 352, 116), 'from the storage').to.equal(left);
		expect(moved('flow', SUN, 310, 352, 252), 'into the car').to.equal(right);
	});

	it('says what to do as long as nothing is set up', () => {
		for (const view of VIEWS) {
			expect(texts(draw({ view }, {})), view).to.include('Noch keine Datenpunkte');
			expect(texts(draw({ view, gridId: 'grid' }, {})), view).not.to.include('Noch keine Datenpunkte');
		}
		const label = (config: EnergyConfig): string => {
			const box = buildEnergyPage(config, () => null).boxes[0];
			return box.kind === 'hero' ? box.label : '';
		};
		expect(label({ view: 'grid' })).to.equal('NOCH KEINE DATENPUNKTE');
		expect(label({ view: 'grid', gridId: 'grid' })).to.equal('NETZBEZUG JETZT');
	});

	it('reads the phases in the unit of the page', () => {
		const config: EnergyConfig = { view: 'grid', powerUnit: 'kW', phases: [{ id: 'p' }], phaseMax: 2000 };
		const row = buildEnergyPage(config, () => 1.5).boxes.find(box => box.kind === 'row');
		expect(row).to.include({ text: '1.500 W', percent: 75 });
	});

	it('a device can be tapped when a page is set', () => {
		for (const view of VIEWS) {
			expect(draw({ ...FULL, view }, SUN).hits).to.deep.equal([]);
			const page = draw({ ...FULL, view, links: { car: 'w' } }, SUN);
			expect(page.hits.map(hit => hit.action)).to.deep.equal(['open:car']);
			expect(drawnTapAt(page, 404, 226)?.action).to.equal('open:car');
		}
	});
});

describe('energy page: settings and panel', () => {
	it('keeps its settings and lists its datapoints', () => {
		const [page] = parsePages(serializePages([DEMO_SOLAR_PAGE])).pages;
		expect(page.energy).to.deep.equal(DEMO_SOLAR_PAGE.energy);
		expect(energyIds(FULL)).to.have.length(10);
		expect(energyIds({ ...FULL, view: undefined })).to.have.members(['grid', 'd2']);
	});

	it('the demo adds up', () => {
		const values = demoValues(new Date(2026, 5, 1, 12, 5), true);
		expect(values.pv_leistung + values.netz_leistung).to.equal(
			values.haus_leistung + values.batterie_leistung + values.wallbox_leistung,
		);
	});

	it('opens the wallbox page, reads its datapoints and moves only while it is shown', async () => {
		const sent: string[] = [];
		const values = new Map<string, any>(Object.entries({ ...SUN, w: 7400 }));
		const adapter = {
			delay: () => Promise.resolve(),
			setTimeout: () => 1,
			clearTimeout: () => {},
			log: { debug: () => {}, warn: () => {}, info: () => {} },
		};
		const host: any = {
			adapter,
			dev: false,
			values,
			publish: (_t: string, p: string) => Promise.resolve(sent.push(p)),
		};
		const pages = [
			{
				id: 'e',
				name: 'ENERGIE',
				type: 'energy',
				energy: { ...FULL, view: 'flow', carId: '', links: { car: 'box' } },
			},
			{ id: 'box', name: 'WALLBOX', type: 'wallbox', wallbox: { powerId: 'w' } },
		];
		const runtime: any = new PanelRuntime(host, { id: 'p', name: 'P', topic: 'x' } as any, {
			pages: JSON.stringify(pages),
		});
		expect(runtime.stateIds).to.include('w');
		runtime.moveEnergy();
		expect(sent).to.deep.equal([]);
		await runtime.panel.showPage('e');
		expect(sent.join()).to.include('7,4 kW');
		sent.length = 0;
		runtime.moveEnergy();
		await new Promise(resolve => setImmediate(resolve));
		expect(sent.join()).to.include('dr~f~').and.not.include('rm~hdr');
		await runtime.drawnAction(runtime.pages[0], 'open:car');
		expect(runtime.panel.shownPage).to.equal('box');
	});
});
