// The runtime of a panel with a fake adapter.
import { expect } from 'chai';
import { PanelRuntime } from './panel-runtime';
import { DEMO_STATES } from './demo';
import { DEMO_BYD_PAGE, DEMO_VALETUDO_PAGE } from './pages';
describe('robot page in the runtime', () => {
	it('takes taps, starts, shows and forgets', async () => {
		const values = new Map<string, any>(DEMO_STATES.map(({ name, def }) => [`nspanel-ui.0.demo.${name}`, def]));
		const written: [string, any][] = [];
		const sent: string[] = [];
		const nothing = (): void => undefined;
		const adapter: any = {
			log: { debug: nothing, info: nothing, warn: nothing, error: nothing },
			delay: () => Promise.resolve(),
			setTimeout: () => 1,
			clearTimeout: nothing,
			setInterval: () => 1,
			clearInterval: nothing,
			setForeignStateAsync: (id: string, value: any) => Promise.resolve(written.push([id, value])),
			setStateAsync: () => Promise.resolve(),
			setStateChangedAsync: () => Promise.resolve(),
			getStateAsync: () => Promise.resolve(null),
		};
		const host: any = {
			shippedTft: () => '',
			update: () => Promise.resolve(),
			adapter,
			dev: true,
			values,
			publish: (_t: string, p: string) => Promise.resolve(sent.push(p)),
		};
		const runtime: any = new PanelRuntime(host, { id: 'p', name: 'P', topic: 'x' } as any, {
			pages: JSON.stringify([DEMO_VALETUDO_PAGE]),
		});
		const B = 'nspanel-ui.0.demo.valetudo.';
		expect(runtime.isOptional(`${B}MapData.segments`)).to.equal(true);
		await runtime.panel.showPage('valetudo');
		await runtime.robotAction(runtime.pages[0], 'room:19');
		expect(sent.join()).to.include('START (1)');
		await runtime.robotAction(runtime.pages[0], 'start');
		expect(written).to.deep.equal([[`${B}MapSegmentationCapability.clean.set`, '{"segment_ids":["19"]}']]);
		const set = async (path: string, value: any): Promise<void> => {
			values.set(B + path, value);
			runtime.stateChanged(B + path);
			await new Promise(resolve => setTimeout(resolve, 5));
		};
		await set('MapSegmentationCapability.clean.set', written[0][1]);
		sent.length = 0;
		await set('StatusStateAttribute.status', 'cleaning');
		expect(sent.join()).to.include('Küche').and.include('PAUSE').and.include('SAUGT');
		sent.length = 0;
		await set('StatusStateAttribute.status', 'docked');
		expect(sent.join()).to.include('STATION').and.include('RÄUME WÄHLEN');
		expect(runtime.robots.get('valetudo').running).to.deep.equal([]);
	});
});

describe('car page in the runtime', () => {
	it('unlocks with the PIN and opens the climate', async () => {
		const values = new Map<string, any>(DEMO_STATES.map(({ name, def }) => [`nspanel-ui.0.demo.${name}`, def]));
		const written: [string, any][] = [];
		const sent: string[] = [];
		const nothing = (): void => undefined;
		const adapter: any = {
			log: { debug: nothing, info: nothing, warn: nothing, error: nothing },
			delay: () => Promise.resolve(),
			setTimeout: () => 1,
			clearTimeout: nothing,
			setForeignStateAsync: (id: string, value: any) => Promise.resolve(written.push([id, value])),
			setStateAsync: () => Promise.resolve(),
			setStateChangedAsync: () => Promise.resolve(),
		};
		const host: any = {
			shippedTft: () => '',
			adapter,
			dev: true,
			values,
			publish: (_t: string, p: string) => Promise.resolve(sent.push(p)),
		};
		const runtime: any = new PanelRuntime(host, { id: 'p', name: 'P', topic: 'x' } as any, {
			pinCode: '1234',
			pages: JSON.stringify([{ ...DEMO_BYD_PAGE, car: { ...DEMO_BYD_PAGE.car, pin: true } }]),
		});
		const B = 'nspanel-ui.0.demo.byd.';
		expect(runtime.isOptional(`${B}status.skylight`)).to.equal(true);
		await runtime.panel.showPage('byd');
		expect(sent.join()).to.include('72%');
		await runtime.drawnAction(runtime.pages[0], 'lock');
		expect(runtime.panel.page).to.equal('pin');
		expect(written).to.deep.equal([]);
		const { run } = runtime.panel.pin.action;
		await runtime.panel.showPage('byd');
		run();
		await new Promise(resolve => setTimeout(resolve, 5));
		expect(written).to.deep.equal([[`${B}remote.lock`, false]]);
		for (const door of ['leftFront', 'rightFront', 'leftRear', 'rightRear']) {
			values.set(`${B}status.${door}DoorLock`, 1);
		}
		runtime.cars.get('byd').busy = undefined;
		await runtime.drawnAction(runtime.pages[0], 'climate');
		expect(runtime.panel.shownDetail).to.equal('car:byd');
		sent.length = 0;
		await runtime.detailTap('car:byd', { action: 'warmer', ratio: 0 });
		expect(sent.join()).to.include('22°');
		await runtime.detailTap('car:byd', { action: 'go', ratio: 0 });
		expect(written.slice(1).map(entry => entry[1])).to.deep.equal([22, 10, true]);
	});
});

describe('command datapoints in the runtime', () => {
	it('sends the command and confirms it', () => {
		const written: [string, any, boolean][] = [];
		const sent: string[] = [];
		const nothing = (): void => undefined;
		const adapter: any = {
			log: { debug: nothing, info: nothing, warn: nothing, error: nothing },
			setTimeout: () => 1,
			clearTimeout: nothing,
			setStateAsync: (id: string, value: any, ack: boolean) => Promise.resolve(written.push([id, value, ack])),
		};
		const host: any = {
			shippedTft: () => '',
			adapter,
			values: new Map(),
			publish: (topic: string) => Promise.resolve(sent.push(topic)),
		};
		const runtime = new PanelRuntime(host, { id: 'p', name: 'P', topic: 'x' } as any, {});
		runtime.command('buzzer', 2);
		expect(sent.join()).to.include('cmnd/x/');
		runtime.command('notify', 'Hallo');
		expect(written).to.deep.equal([
			['panels.p.buzzer', 2, true],
			['panels.p.notify', 'Hallo', true],
		]);
	});

	it('confirms commands from before the start without running them', async () => {
		const written: [string, any, boolean][] = [];
		const states: Record<string, any> = {
			'panels.p.notify': { val: 'Alt', ack: false },
			'panels.p.buzzer': { val: 5, ack: true },
		};
		const adapter: any = {
			getStateAsync: (id: string) => Promise.resolve(states[id]),
			setStateAsync: (id: string, value: any, ack: boolean) => Promise.resolve(written.push([id, value, ack])),
		};
		const sent: string[] = [];
		const host: any = {
			shippedTft: () => '',
			adapter,
			values: new Map(),
			publish: (_t: string, p: string) => Promise.resolve(sent.push(p)),
		};
		const runtime: any = new PanelRuntime(host, { id: 'p', name: 'P', topic: 'x' } as any, {});
		await runtime.confirmOldCommands();
		expect(written).to.deep.equal([['panels.p.notify', 'Alt', true]]);
		expect(sent).to.deep.equal([]);
	});
});
