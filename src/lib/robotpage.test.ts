import { expect } from 'chai';
import { DEMO_ROBOT_FOLDER, DEMO_ROBOT_PATHS, demoRobotStep, DEMO_STATES } from './demo';
import { drawnTapAt, themeOf, type DrawnPage, type Getter, type StateValue } from './draw';
import { DEMO_ROBOT_PAGE, DEMO_VALETUDO_PAGE, parsePages, serializePages, type RobotConfig } from './pages';
import { pageSymbol } from './pagestatus';
import {
	buildRobotPage,
	newRobotMemory,
	parseSegments,
	robotCommands,
	robotIds,
	robotRooms,
	robotSeen,
	robotState,
	robotStatus,
	robotTap,
	valetudoBase,
	type RobotMemory,
} from './robotpage';

const THEME = themeOf();
const BASE = 'nspanel-ui.0.demo.valetudo';
const VALETUDO = DEMO_VALETUDO_PAGE.robot!;
const OWN = DEMO_ROBOT_PAGE.robot!;

function demo(changes: Record<string, StateValue> = {}): Map<string, StateValue> {
	const values = new Map<string, StateValue>(DEMO_STATES.map(({ name, def }) => [`nspanel-ui.0.demo.${name}`, def]));
	for (const [path, value] of Object.entries(changes)) {
		values.set(`${BASE}.${path}`, value);
	}
	return values;
}

const getter =
	(values: Map<string, StateValue>): Getter =>
	id =>
		values.get(id);

function draw(config: RobotConfig | undefined, values: Map<string, StateValue>, memory?: RobotMemory): DrawnPage {
	const page = buildRobotPage(THEME, 'Roboter', config, getter(values), memory);
	for (const message of page.groups.flat()) {
		const [, kind, x, y, w, h] = message.split('~');
		expect(kind, message).to.be.oneOf(['f', 'b', 't']);
		for (const part of [x, y, w, h]) {
			expect(Number.isInteger(Number(part)), message).to.equal(true);
		}
		expect(Number(w), message).to.be.above(0);
		if (message.endsWith(`~${THEME.bg}`)) {
			// clears a little beyond the edge
			continue;
		}
		expect(Number(x), message).to.be.at.least(20);
		expect(Number(x) + Number(w), message).to.be.at.most(460);
		expect(Number(y) + Number(h), message).to.be.at.most(304);
	}
	return page;
}

/** texts of a page */
function texts(page: DrawnPage): string[] {
	return page.groups
		.flat()
		.filter(message => message.startsWith('dr~t~'))
		.map(message => message.split('~').slice(10).join('~'));
}

const actions = (page: DrawnPage): string[] => page.hits.map(hit => hit.action);

describe('robot page with Valetudo', () => {
	it('finds the folder from any datapoint of the robot', () => {
		const folder = 'mqtt.0.valetudo.Robo-1';
		for (const id of [
			folder,
			`${folder}.$state`,
			`${folder}.BasicControlCapability.operation.set`,
			`${folder}.StatusStateAttribute.status`,
			`${folder}.MapData.segments`,
		]) {
			expect(valetudoBase(id)).to.equal(folder);
		}
		expect(robotIds({ kind: 'valetudo' })).to.deep.equal([]);
	});

	it('reads the rooms, in the chosen order and without the hidden ones', () => {
		expect(parseSegments('{"16":"Büro","17":null}')).to.deep.equal([
			{ key: '16', name: 'Büro' },
			{ key: '17', name: '17' },
		]);
		expect(parseSegments('{')).to.deep.equal([]);
		expect(parseSegments('[1]')).to.deep.equal([]);
		expect(parseSegments(null)).to.deep.equal([]);
		const rooms = robotRooms({ ...VALETUDO, order: ['21', '17'], hidden: ['16'] }, getter(demo()));
		expect(rooms.map(room => room.key).slice(0, 2)).to.deep.equal(['21', '17']);
		expect(rooms).to.have.length(7);
	});

	it('chooses rooms in order and starts them', () => {
		const memory = newRobotMemory();
		const get = getter(demo());
		for (const key of ['19', '16', '17', '16']) {
			expect(robotTap(VALETUDO, memory, `room:${key}`, get).writes).to.deep.equal([]);
		}
		expect(texts(draw(VALETUDO, demo(), memory))).to.include.members(['1.', '2.', 'START (2)']);
		const { writes, release } = robotTap(VALETUDO, memory, 'start', get);
		expect(writes[0].id).to.equal(`${BASE}.MapSegmentationCapability.clean.set`);
		expect(JSON.parse(String(writes[0].value))).to.deep.equal({ segment_ids: ['19', '17'], customOrder: true });
		expect(release).to.deep.equal([]);
		expect(memory.selected).to.deep.equal([]);
	});

	it('shows a cleaning, whoever started it, and forgets it at the dock', () => {
		const memory = newRobotMemory();
		const clean = `${BASE}.MapSegmentationCapability.clean.set`;
		const values = demo({ 'MapSegmentationCapability.clean.set': '{"segment_ids":[19]}' });
		robotSeen(VALETUDO, memory, getter(values), clean);
		values.set(`${BASE}.StatusStateAttribute.status`, 'cleaning');
		values.set(`${BASE}.CurrentStatisticsCapability.area`, 140_000);
		values.set(`${BASE}.CurrentStatisticsCapability.time`, 720);
		robotSeen(VALETUDO, memory, getter(values), `${BASE}.StatusStateAttribute.status`);
		const page = draw(VALETUDO, values, memory);
		expect(texts(page)).to.include.members([
			'SAUGT',
			'Küche · 14 m² · 12 min',
			'saugt',
			'PAUSE',
			'STOP',
			'STATION',
		]);
		expect(actions(page)).to.include.members(['pause', 'stop', 'home']);
		expect(actions(page).some(action => action.startsWith('room'))).to.equal(false);
		// the empty command afterwards changes nothing
		values.set(clean, '');
		robotSeen(VALETUDO, memory, getter(values), clean);
		expect(memory.running).to.deep.equal(['19']);
		values.set(`${BASE}.StatusStateAttribute.status`, 'docked');
		robotSeen(VALETUDO, memory, getter(values), `${BASE}.StatusStateAttribute.status`);
		expect(memory.running).to.deep.equal([]);
	});

	it('steps through the presets the robot offers', () => {
		const memory = newRobotMemory();
		const tap = (action: string, values = demo()): unknown =>
			robotTap(VALETUDO, memory, action, getter(values)).writes[0]?.value;
		expect(tap('fan')).to.equal('high');
		expect(tap('mode')).to.equal('vacuum');
		expect(tap('fan', demo({ 'FanSpeedControlCapability.preset': 'max' }))).to.equal('low');
		// mopping only: the suction is off
		const mop = demo({ 'OperationModeControlCapability.preset': 'mop' });
		expect(tap('fan', mop)).to.equal(undefined);
		expect(actions(draw(VALETUDO, mop)))
			.to.include('water')
			.and.not.include('fan');
	});

	it('leaves out what the robot does not have', () => {
		const values = demo();
		for (const path of DEMO_ROBOT_PATHS) {
			if (!/Status|Battery|MapData|MapSeg|Basic/.test(path)) {
				values.delete(`${BASE}.${path}`);
			}
		}
		const page = draw(VALETUDO, values);
		expect(actions(page)).to.not.include.members(['care', 'mode', 'fan', 'water']);
		expect(texts(page)).to.include('RÄUME WÄHLEN');
		expect(page.hits.filter(hit => !hit.action.startsWith('room'))).to.have.length(0);
	});

	it('offers the way home when it stands in the flat', () => {
		expect(actions(draw(VALETUDO, demo({ 'StatusStateAttribute.status': 'idle' })))).to.include('home');
	});

	it('says when the robot is gone or stuck', () => {
		const gone = draw(VALETUDO, demo({ $state: 'lost' }));
		expect(texts(gone)).to.include.members(['OFFLINE', 'nicht erreichbar']);
		expect(actions(gone)).to.deep.equal(['care']);
		const stuck = demo({
			'StatusStateAttribute.status': 'error',
			'StatusStateAttribute.error_description': 'Main brush jammed',
		});
		expect(texts(draw(VALETUDO, stuck))).to.include.members(['FEHLER', 'Main brush jammed']);
		expect(robotStatus(VALETUDO, getter(stuck)).attention).to.equal(true);
	});

	it('shows wear parts in hours or percent', () => {
		const memory = { ...newRobotMemory(), care: true };
		const hours = draw(VALETUDO, demo(), memory);
		expect(hours.title).to.equal('PFLEGE');
		expect(texts(hours)).to.include.members([
			'noch 246 h',
			'noch 82 h',
			'bald wechseln',
			'noch 19 h',
			'LEEREN',
			'SUCHEN',
			'34 m² · 41 min',
		]);
		const percent = demo({ 'ConsumableMonitoringCapability.brush-main': 64 });
		expect(texts(draw(VALETUDO, percent, memory))).to.include('noch 64%');
		expect(robotTap(VALETUDO, memory, 'find', getter(demo())).writes).to.deep.equal([
			{ id: `${BASE}.LocateCapability.locate.set`, value: 'PERFORM' },
		]);
	});

	it('turns the page with more than 8 rooms', () => {
		const rooms = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i), `Raum ${i + 10}`]));
		const values = demo({ 'MapData.segments': JSON.stringify(rooms) });
		const memory = newRobotMemory();
		const first = draw(VALETUDO, values, memory);
		expect(actions(first).filter(action => action.startsWith('room'))).to.have.length(8);
		expect(drawnTapAt(first, 330, 30)?.action).to.equal('page');
		expect(drawnTapAt(first, 420, 30)?.action).to.equal('care');
		robotTap(VALETUDO, memory, 'page', getter(values));
		expect(actions(draw(VALETUDO, values, memory)).filter(action => action.startsWith('room'))).to.have.length(4);
	});
});

describe('robot page with own datapoints', () => {
	it('starts a room and lets a push button go', () => {
		const config: RobotConfig = {
			rooms: [
				{ name: 'Küche', id: 'a' },
				{ name: 'Bad', id: 'b', value: '17' },
			],
		};
		const get = getter(new Map<string, StateValue>([['b', 0]]));
		expect(robotTap(config, newRobotMemory(), 'room:0', get)).to.deep.equal({
			writes: [{ id: 'a', value: true }],
			release: [{ id: 'a', value: false }],
		});
		expect(robotTap(config, newRobotMemory(), 'room:1', get)).to.deep.equal({
			writes: [{ id: 'b', value: 17 }],
			release: [],
		});
	});

	it('works with push buttons only: last room and a large stop', () => {
		const config: RobotConfig = { rooms: [{ name: 'Küche', id: 'a' }], stopId: 's' };
		const memory = newRobotMemory();
		robotSeen(config, memory, getter(new Map([['a', true]])), 'a');
		robotSeen(config, memory, getter(new Map([['a', false]])), 'a');
		const page = draw(config, new Map(), memory);
		expect(texts(page)).to.include.members(['ZULETZT', 'Küche', 'STOP']);
		expect(drawnTapAt(page, 100, 260)?.action).to.equal('stop');
	});

	it('understands words, numbers and own values', () => {
		const state = (value: StateValue, more: RobotConfig = {}): unknown =>
			robotState({ statusId: 's', ...more }, () => value);
		expect(
			['Charging', 'Returning to dock', 'segment cleaning', 'Paused', 'Bürste klemmt', 'standby', ''].map(value =>
				state(value),
			),
		).to.deep.equal(['docked', 'returning', 'cleaning', 'paused', 'error', 'idle', undefined]);
		expect([8, '18', 10, 6, 12].map(value => state(value, { statusMap: 'roborock' }))).to.deep.equal([
			'docked',
			'cleaning',
			'paused',
			'returning',
			'error',
		]);
		const own: RobotConfig = { statusMap: 'own', values: { cleaning: '3, 4', docked: 'Home' } };
		expect([4, 'home', 9].map(value => state(value, own))).to.deep.equal(['cleaning', 'docked', undefined]);
	});

	it('shows the room from the datapoint of the robot', () => {
		const values = new Map<string, StateValue>([
			['s', 'cleaning'],
			['c', 'küche'],
		]);
		const config: RobotConfig = {
			statusId: 's',
			currentId: 'c',
			pauseId: 'p',
			rooms: [{ name: 'Küche', id: 'a' }],
		};
		expect(texts(draw(config, values)).filter(text => text === 'Küche')).to.have.length(2);
		expect(actions(draw(config, values))).to.include('pause');
		values.set('s', 'paused');
		// one datapoint for both
		expect(robotTap(config, newRobotMemory(), 'resume', getter(values)).writes[0].id).to.equal('p');
	});

	it('draws every state, with and without rooms', () => {
		for (const status of ['docked', 'cleaning', 'paused', 'returning', 'error', 'idle']) {
			for (const level of [0, 1, 100]) {
				const values = demo({ 'StatusStateAttribute.status': status, 'BatteryStateAttribute.level': level });
				draw(OWN, values);
				draw(VALETUDO, values);
			}
		}
		draw(undefined, new Map());
		draw({ kind: 'valetudo' }, new Map());
	});
});

describe('robot in menu, tiles and demo', () => {
	it('keeps its settings and has a symbol and a status', () => {
		const [page] = parsePages(serializePages([DEMO_VALETUDO_PAGE])).pages;
		expect(page.robot?.base).to.equal(BASE);
		expect(pageSymbol(page)).to.equal('robot-vacuum');
		expect(robotStatus(page.robot, getter(demo()))).to.deep.equal({ status: 'Station 100%', attention: false });
	});

	it('offers rooms and buttons for tiles', () => {
		const commands = robotCommands(VALETUDO, getter(demo()));
		expect(commands).to.have.length(8 + 4);
		expect(commands[0]).to.deep.equal({
			name: 'Bad',
			symbol: 'robot-vacuum',
			id: `${BASE}.MapSegmentationCapability.clean.set`,
			value: '{"segment_ids":["22"]}',
		});
		expect(robotCommands({ rooms: [{ name: 'x' }] }, () => undefined)).to.deep.equal([]);
	});

	it('the demo robot cleans, drives home and charges', () => {
		const now: Record<string, unknown> = Object.fromEntries(
			DEMO_STATES.filter(({ name }) => name.startsWith(`${DEMO_ROBOT_FOLDER}.`)).map(({ name, def }) => [
				name.slice(DEMO_ROBOT_FOLDER.length + 1),
				def,
			]),
		);
		now['MapSegmentationCapability.clean.set'] = '{"segment_ids":["16"]}';
		const seen = new Set<unknown>();
		for (let second = 1; second < 200; second++) {
			Object.assign(now, demoRobotStep(now, second));
			seen.add(now['StatusStateAttribute.status']);
		}
		expect([...seen]).to.deep.equal(['cleaning', 'returning', 'docked']);
		expect(now['MapSegmentationCapability.clean.set']).to.equal('');
		expect(now['BatteryStateAttribute.level']).to.equal(100);
	});
});

/**
 * The pixels of a panel: a circle reaches one pixel further than its box, like on the Nextion.
 *
 * @param messages what is drawn
 * @param screen pixels so far
 */
function paint(messages: string[], screen = new Array<string>(480 * 320).fill(String(THEME.bg))): string[] {
	const fill = (x: number, y: number, w: number, h: number, color: string): void => {
		for (let row = y; row < y + h; row++) {
			screen.fill(color, row * 480 + x, row * 480 + x + w);
		}
	};
	for (const message of messages) {
		const [, kind, ...fields] = message.split('~');
		const [x, y, w, h] = fields.map(Number);
		if (kind === 't') {
			// the text itself counts as one color, its field has the background
			fill(x, y, w, h, `${fields[5]} ${fields.slice(8).join('~')}`);
			continue;
		}
		const r = kind === 'b' ? Number(fields[5]) : 0;
		fill(x + r, y, w - 2 * r, h, fields[4]);
		fill(x, y + r, w, h - 2 * r, fields[4]);
		for (const [cx, cy] of r
			? [
					[x + r, y + r],
					[x + w - r, y + r],
					[x + r, y + h - r],
					[x + w - r, y + h - r],
				]
			: []) {
			for (let dy = -r; dy <= r; dy++) {
				const half = Math.floor(Math.sqrt(r * r - dy * dy));
				fill(cx - half, cy + dy, 2 * half + 1, 1, fields[4]);
			}
		}
	}
	return screen;
}

describe('robot page redrawn in parts', () => {
	/** pixels that are left over after a change, compared to a page drawn from scratch */
	function leftovers(config: RobotConfig, steps: [Record<string, StateValue>, Partial<RobotMemory>][]): string[] {
		const found: string[] = [];
		let last: DrawnPage | undefined;
		let screen: string[] = [];
		for (const [changes, memory] of steps) {
			const page = draw(config, demo(changes), { ...newRobotMemory(), ...memory });
			if (!last || last.title !== page.title || last.groups.length !== page.groups.length) {
				screen = paint(page.groups.flat());
			} else {
				const before = last.groups.map(group => group.join('\n'));
				paint(page.groups.filter((group, i) => group.join('\n') !== before[i]).flat(), screen);
			}
			const fresh = paint(page.groups.flat());
			const at = screen.findIndex((color, place) => color !== fresh[place]);
			if (at >= 0) {
				found.push(`${JSON.stringify(changes)} x ${at % 480} y ${Math.floor(at / 480)}: ${screen[at]}`);
			}
			last = page;
		}
		return found;
	}

	it('only redraws the start button when a room is chosen', () => {
		const [before, after] = [[], ['16']].map(selected => draw(VALETUDO, demo(), { ...newRobotMemory(), selected }));
		const changed = after.groups.filter((group, i) => group.join() !== before.groups[i].join()).flat();
		expect(changed.join()).to.include('START (1)').and.not.include('Saugkraft');
	});

	it('leaves nothing behind', () => {
		const status = (value: string): Record<string, StateValue> => ({ 'StatusStateAttribute.status': value });
		const none: Record<string, StateValue> = {
			'OperationModeControlCapability.preset': null,
			'FanSpeedControlCapability.preset': null,
			'WaterUsageControlCapability.preset': null,
		};
		const two = { 'OperationModeControlCapability.preset': null };
		for (const extra of [{}, two, none]) {
			const steps: [Record<string, StateValue>, Partial<RobotMemory>][] = [
				[status('docked'), {}],
				[status('docked'), { selected: ['16'] }],
				[status('docked'), { selected: ['16', '17'] }],
				[status('docked'), {}],
				[status('docked'), { selected: ['16'] }],
				[status('cleaning'), { running: ['16'] }],
				[status('returning'), {}],
				[status('docked'), {}],
				[status('paused'), { running: ['16'] }],
				[status('idle'), {}],
				[status('error'), {}],
				[status('docked'), { selected: ['19'] }],
			];
			const all = steps.map(([changes, memory]): (typeof steps)[number] => [{ ...changes, ...extra }, memory]);
			expect(leftovers(VALETUDO, all)).to.deep.equal([]);
			expect(leftovers(OWN, all)).to.deep.equal([]);
		}
	});
});
