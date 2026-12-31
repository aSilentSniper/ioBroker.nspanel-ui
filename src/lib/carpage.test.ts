import { expect } from 'chai';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
	buildCarClimate,
	buildCarPage,
	CAR_ASK_MS,
	CAR_BUSY_MS,
	CAR_SENT_MS,
	carBase,
	carIds,
	carModel,
	carSeen,
	carStatus,
	carTap,
	carTile,
	hasCarClimate,
	newCarMemory,
	type CarMemory,
} from './carpage';
import { DEMO_CAR_FOLDER, demoCarStep, DEMO_STATES } from './demo';
import { drawnTapAt, themeOf, type DrawnPage, type Getter, type StateValue } from './draw';
import { DEMO_BYD_PAGE, DEMO_CAR_PAGE, parsePages, serializePages } from './pages';
import { pageSymbol, pageTileInfo } from './pagestatus';
import { buildTilesPage, CHARGE_RED, roomContentMessages } from './roompage';
import { symbolGlyph } from './symbols';

const THEME = { ...themeOf(), centered: true };
const BASE = 'nspanel-ui.0.demo.byd';
const BYD = DEMO_BYD_PAGE.car!;
const OWN = DEMO_CAR_PAGE.car!;
const NOW = 1_800_000_000_000;
const NO_DATA = { points: () => [], schedule: () => [] };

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
const CHARGING = { 'status.chargeState': 1, 'status.fullHour': 2, 'status.fullMinute': 10 };

/**
 * Everything stays in the part of the screen the frame does not hide.
 *
 * @param page the page
 */
function checked(page: DrawnPage): DrawnPage {
	for (const message of page.groups.flat()) {
		const [, kind, ...fields] = message.split('~');
		const [x, y, w, h] = fields.slice(0, 4).map(Number);
		expect(kind, message).to.be.oneOf(['f', 'b', 't', 'l', 'p']);
		expect(
			[x, y, w, h].every(part => Number.isInteger(part)),
			message,
		).to.equal(true);
		if (kind === 'l' || kind === 'p') {
			continue;
		}
		expect(Math.min(w, h), message).to.be.above(0);
		expect(x, message).to.be.at.least(20);
		expect(x + w, message).to.be.at.most(460);
		expect(y, message).to.be.at.least(64);
		expect(y + h, message).to.be.at.most(304);
	}
	return page;
}

function texts(page: DrawnPage): string[] {
	return page.groups
		.flat()
		.filter(message => message.startsWith('dr~t~'))
		.map(message => message.split('~').slice(10).join('~'));
}

describe('car page with a BYD', () => {
	const draw = (changes = {}, config = BYD, memory: CarMemory = newCarMemory(), now = NOW): DrawnPage =>
		checked(buildCarPage(THEME, 'Sealion 7', config, getter(demo(changes)), memory, now));

	it('finds the folder from any datapoint of the car', () => {
		for (const path of ['', '.status', '.status.elecPercent', '.remote.lock', '.general.modelName']) {
			expect(carBase(`byd.0.ABC${path}`)).to.equal('byd.0.ABC');
		}
		expect(carIds({ kind: 'byd' })).to.deep.equal([]);
		const known = new Set(DEMO_STATES.map(({ name }) => `nspanel-ui.0.demo.${name}`));
		const missing = carIds(BYD).filter(id => !known.has(id));
		// the car tells the time until full in one of two ways
		expect(missing).to.deep.equal([`${BASE}.status.remainingHours`, `${BASE}.status.remainingMinutes`]);
	});

	it('takes the picture by model and color, gray without data', () => {
		const picture = (changes = {}, config = BYD): string =>
			draw(changes, config)
				.groups.flat()
				.find(message => message.startsWith('dr~p~'))!;
		expect(picture()).to.equal('dr~p~70~68~44~0~0');
		expect(picture({}, { ...BYD, color: 'blue' })).to.equal('dr~p~70~68~47~0~0');
		expect(picture({ 'general.modelName': 'BYD DOLPHIN' })).to.equal('dr~p~70~68~49~0~0');
		expect(picture({}, { ...BYD, model: 'neutral', color: 'white' })).to.equal('dr~p~70~68~50~0~0');
		expect(picture({ 'status.elecPercent': null })).to.equal('dr~p~70~68~48~0~0');
		expect(carModel(undefined, () => undefined)).to.equal('neutral');
	});

	it('says that an older display software has no picture', () => {
		const page = checked(buildCarPage(themeOf(), 'X', BYD, getter(demo()), newCarMemory(), NOW));
		expect(page.groups.flat().some(message => message.startsWith('dr~p~'))).to.equal(false);
		expect(texts(page)).to.include('0.10.0');
	});

	it('ships the pictures of the display software for the admin', () => {
		const icons = join(__dirname, '../../hmi/icons');
		const files = readdirSync(icons)
			.filter(file => file.endsWith('.png'))
			.sort();
		const first = files.findIndex(file => file.startsWith('zzc0'));
		expect(first).to.equal(44);
		for (let i = 0; i < 10; i++) {
			const copy = readFileSync(join(__dirname, `../../admin/cars/${first + i}.png`));
			expect(copy.equals(readFileSync(join(icons, files[first + i])))).to.equal(true);
		}
	});

	it('shows charge, range, tyres and what is open', () => {
		const page = draw();
		expect(page.chip).to.equal('Alles zu');
		expect(texts(page)).to.include.members(['72%', '312 km', '13.060 km', '2,5', 'bar', 'Zu', 'Klima']);
		expect(draw(CHARGING).chip).to.equal('Lädt');
		expect(texts(draw(CHARGING))).to.include('voll in 2:10');
		expect(texts(draw({ ...CHARGING, 'status.fullHour': -1, 'status.fullMinute': -1 }))).to.include('Lädt');
		const lines = (changes: object): string[] =>
			draw(changes)
				.groups.flat()
				.filter(message => message.startsWith('dr~l~'));
		expect(lines({})).to.deep.equal([]);
		expect(lines({ 'status.leftFrontDoor': 1 })).to.have.length(10);
		expect(lines({ 'status.leftFrontDoor': 1 })[0]).to.match(/^dr~l~86~157~58~183~/);
		expect(lines({ 'status.rightFrontDoor': 1 })[0]).to.match(/^dr~l~166~157~194~183~/);
		expect(draw({ 'status.rightRearDoor': 1 }).chip).to.equal('Tür offen');
		expect(draw({ 'status.trunkLid': 1 }).chip).to.equal('Klappe offen');
		expect(draw({ 'status.skylight': 2 }).chip).to.equal('Fenster offen');
	});

	it('marks a low tyre in every unit and leaves out one that is not measured', () => {
		const yellow = (changes: object): string | undefined =>
			draw(changes)
				.groups.flat()
				.find(message => message.split('~')[6] === String(THEME.warn));
		expect(yellow({})).to.equal(undefined);
		expect(yellow({ 'status.leftRearTirepressure': 2.1 })).to.match(/~2,1$/);
		const psi = Object.fromEntries(
			['leftFront', 'rightFront', 'leftRear', 'rightRear'].map(tire => [`status.${tire}Tirepressure`, 36]),
		);
		expect(yellow({ ...psi, 'status.tirePressUnit': 2 })).to.equal(undefined);
		expect(yellow({ ...psi, 'status.tirePressUnit': 2, 'status.leftFrontTirepressure': 31 })).to.match(/~31$/);
		expect(texts(draw({ 'status.leftFrontTirepressure': 0 })).filter(text => text === 'bar')).to.have.length(3);
	});

	it('does nothing without data', () => {
		const page = draw({ 'status.elecPercent': null });
		expect(page.hits).to.deep.equal([]);
		expect(texts(page)).to.include.members(['--', 'keine Daten', 'Schloss']);
		const get = getter(demo({ 'status.elecPercent': null }));
		expect(carTap(BYD, newCarMemory(), 'climate', get, NOW)).to.deep.equal({ writes: [] });
	});

	it('unlocks only with the second tap in time, and locks at once', () => {
		const values = demo();
		const get = getter(values);
		const memory = newCarMemory();
		expect(carTap(BYD, memory, 'lock', get, NOW).writes).to.deep.equal([]);
		expect(texts(draw({}, BYD, memory))).to.include('Nochmal');
		// too late: it asks again
		expect(carTap(BYD, memory, 'lock', get, NOW + CAR_ASK_MS).writes).to.deep.equal([]);
		// another button in between forgets the first tap
		carTap(BYD, memory, 'find', get, NOW + CAR_ASK_MS + 10);
		const later = NOW + CAR_ASK_MS + CAR_SENT_MS + 20;
		expect(carTap(BYD, memory, 'lock', get, later).writes).to.deep.equal([]);
		expect(carTap(BYD, memory, 'lock', get, later + 1000).writes).to.deep.equal([
			{ id: `${BASE}.remote.lock`, value: false },
		]);
		for (const door of ['leftFront', 'rightFront', 'leftRear', 'rightRear']) {
			values.set(`${BASE}.status.${door}DoorLock`, 1);
		}
		expect(carTap(BYD, newCarMemory(), 'lock', get, NOW).writes).to.deep.equal([
			{ id: `${BASE}.remote.lock`, value: true },
		]);
	});

	it('has six places for buttons and values', () => {
		expect(texts(draw())).to.include.members(['19°', 'Innen']).and.not.include('Akku');
		expect(texts(draw({ 'general.modelName': 'BYD DOLPHIN' }))).to.include('Akku');
		const slots = ['outside', 'consumption', 'flash', 'refresh', 'none', 'battery'] as const;
		const page = draw({}, { ...BYD, slots: [...slots] });
		expect(texts(page)).to.include.members(['8°', 'Außen', '18,4', 'kWh/100', 'Blinken', 'Neu laden', 'Akku']);
		expect(page.hits.map(hit => hit.action)).to.deep.equal(['flash', 'refresh', 'battery']);
		expect(carTap(BYD, newCarMemory(), 'refresh', getter(demo()), NOW).writes).to.deep.equal([
			{ id: `${BASE}.remote.refresh`, value: true },
		]);
		// a kind of a newer version falls back to the usual one
		expect(texts(draw({}, { ...BYD, slots: ['new' as 'none'] }))).to.include('Zu');
	});

	it('shows no outside temperature without data of the climate unit', () => {
		const outside = (values: Record<string, number>): string[] =>
			texts(draw(values, { ...BYD, slots: ['outside'] }));
		expect(outside({ 'status.tempOutCar': 0, 'status.status': 0 }))
			.to.include('--')
			.and.not.include('0°');
		expect(outside({ 'status.tempOutCar': 0, 'status.status': 2 })).to.include('0°');
		expect(outside({ 'status.tempOutCar': -3, 'status.status': 2 })).to.include('-3°');
	});

	it('asks for the PIN instead of the second tap', () => {
		const get = getter(demo());
		const memory = newCarMemory();
		expect(carTap({ ...BYD, pin: true }, memory, 'lock', get, NOW)).to.deep.equal({ writes: [], pin: true });
		expect(carTap({ ...BYD, pin: true }, memory, 'unlock', get, NOW).writes[0].value).to.equal(false);
	});

	it('shows "sendet" until the car answers, and takes no other command meanwhile', () => {
		const values = demo();
		const get = getter(values);
		const memory = newCarMemory();
		const shown = (now: number): string[] => texts(buildCarPage(THEME, 'X', BYD, get, memory, now));
		expect(carTap(BYD, memory, 'seat', get, NOW).writes).to.deep.equal([
			{ id: `${BASE}.remote.seatHeat`, value: true },
		]);
		expect(shown(NOW + 20_000))
			.to.include('sendet')
			.and.not.include('Sitze');
		expect(carTap(BYD, memory, 'battery', get, NOW + 20_000).writes).to.deep.equal([]);
		values.set(`${BASE}.status.mainSeatHeatState`, 3);
		expect(shown(NOW + 20_000)).to.include('Sitze');
		expect(carTap(BYD, memory, 'seat', get, NOW + 30_000).writes[0].value).to.equal(false);
		// no answer at all
		expect(shown(NOW + 30_000 + CAR_BUSY_MS)).to.include('Sitze');
	});

	it('has a simple climate button without the datapoints for temperature and time', () => {
		const get = getter(demo({ 'remote.climateTemperature': null }));
		expect(hasCarClimate(BYD, get)).to.equal(false);
		expect(carTap(BYD, newCarMemory(), 'climate', get, NOW).writes).to.deep.equal([
			{ id: `${BASE}.remote.climate`, value: true },
		]);
		expect(carTap(BYD, newCarMemory(), 'climate', getter(demo()), NOW)).to.deep.equal({
			writes: [],
			climate: true,
		});
	});

	it('shows the climate only while the car says it runs', () => {
		const button = (state: number): string =>
			draw({ 'status.airRunState': state, 'remote.climate': true })
				.groups.flat()
				.find(message => message.startsWith('dr~b~316~144~'))!;
		expect(button(1)).to.include(`~${THEME.accent}~`);
		expect(button(2)).to.include(`~${THEME.tile}~`);
	});

	it('starts, changes and ends the climate', () => {
		const values = demo();
		const get = getter(values);
		const memory = newCarMemory();
		const view = (now: number): DrawnPage => checked(buildCarClimate(THEME, BYD, get, memory, now));
		expect(view(NOW).chip).to.equal('Aus');
		expect(texts(view(NOW))).to.include.members(['21°', 'innen 19°', 'Starten', '21° · 10 min']);
		for (let i = 0; i < 20; i++) {
			carTap(BYD, memory, 'warmer', get, NOW);
		}
		expect(texts(view(NOW))).to.include('31°');
		for (let i = 0; i < 20; i++) {
			carTap(BYD, memory, 'colder', get, NOW);
		}
		expect(texts(view(NOW))).to.include('15°');
		expect(drawnTapAt(view(NOW), 360, 190)?.action).to.equal('minutes:30');
		carTap(BYD, memory, 'minutes:20', get, NOW);
		expect(carTap(BYD, memory, 'go', get, NOW).writes).to.deep.equal([
			{ id: `${BASE}.remote.climateTemperature`, value: 15 },
			{ id: `${BASE}.remote.climateDuration`, value: 20 },
			{ id: `${BASE}.remote.climate`, value: true },
		]);
		carSeen(BYD, memory, get, NOW + 10_000);
		expect(view(NOW + 10_000).chip).to.equal('sendet …');
		values.set(`${BASE}.status.airRunState`, 1);
		const later = NOW + 5 * 60_000;
		expect(view(later).chip).to.equal('noch 15 min');
		expect(texts(view(later))).to.include.members(['Ausschalten', '15° · noch 15 min']);
		carTap(BYD, memory, 'warmer', get, later);
		expect(texts(view(later))).to.include('Übernehmen');
		carTap(BYD, memory, 'colder', get, later);
		expect(carTap(BYD, memory, 'go', get, later).writes).to.deep.equal([
			{ id: `${BASE}.remote.climate`, value: false },
		]);
		// switched on in the app: nobody knows for how long
		expect(view(later + CAR_BUSY_MS).chip).to.equal('läuft');
		expect(texts(view(later + CAR_BUSY_MS))).to.include('über die App gestartet');
	});

	it('forgets a climate that went off', () => {
		const get = getter(demo());
		const memory = newCarMemory();
		carTap(BYD, memory, 'go', get, NOW);
		carSeen(BYD, memory, get, NOW + CAR_BUSY_MS);
		expect(memory.run).to.equal(undefined);
	});
});

describe('car page with own datapoints', () => {
	const draw = (changes = {}, config = OWN): DrawnPage =>
		checked(buildCarPage(THEME, 'Auto', config, getter(demo(changes))));

	it('shows charge, range, state and four values', () => {
		const page = draw();
		expect(page.chip).to.equal('Verriegelt');
		expect(texts(page)).to.deep.equal([
			'72%',
			'312 km Reichweite',
			'Nicht angesteckt',
			'Kilometer',
			'13.060',
			'Innen',
			'19°',
			'Schloss',
			'ZU',
			'Klima',
			'AUS',
		]);
		expect(draw({ 'status.chargeState': 1 }).chip).to.equal('Lädt');
		expect(texts(draw({ 'status.chargeState': 1 }))).to.include('Lädt · 7,4 kW');
		expect(texts(draw({ 'status.chargeState': 15 }))).to.include('Angesteckt');
		expect(texts(draw({ 'status.elecPercent': 9 }))).to.include('Bald laden');
		const open = draw({ 'remote.lock': false });
		expect(open.chip).to.equal('Offen');
		expect(open.groups.flat().filter(message => message.endsWith(`~${CHARGE_RED}~14`))).to.have.length(1);
	});

	it('needs only the charge, and every charge can be drawn', () => {
		const config = { levelId: 'x' };
		expect(carIds(config)).to.deep.equal(['x']);
		for (let level = 0; level <= 100; level++) {
			const page = checked(buildCarPage(THEME, 'A', config, () => level));
			expect(texts(page).filter(text => text !== '')).to.deep.equal(
				level <= 15 ? [`${level}%`, 'Bald laden'] : [`${level}%`],
			);
		}
		expect(texts(checked(buildCarPage(THEME, 'A', undefined, () => undefined)))).to.include('Keine Daten');
	});

	it('knows the time until full in minutes and hours', () => {
		const values: Record<string, StateValue> = { l: 50, c: 'on', r: 1.5, w: 11000 };
		const config = { levelId: 'l', chargingId: 'c', chargingValue: 'fast, on', remainingId: 'r', powerId: 'w' };
		const shown = (unit: 'h' | 'min'): string[] =>
			texts(buildCarPage(THEME, 'A', { ...config, remainingUnit: unit }, id => values[id]));
		expect(shown('h')).to.include('voll in 1:30 h · 11 kW');
		expect(shown('min')).to.include('voll in 0:02 h · 11 kW');
	});
});

describe('car on tiles and in the settings', () => {
	it('has a status for the menu and the floor plan', () => {
		expect(carStatus(BYD, getter(demo()))).to.deep.equal({ status: '72% · 312 km', attention: false });
		expect(carStatus(BYD, getter(demo(CHARGING)))).to.deep.equal({ status: '72% · voll in 2:10', attention: true });
		expect(carStatus(undefined, () => undefined)).to.deep.equal({ status: '--', attention: false });
	});

	it('shows number, bar and lock on its tile', () => {
		const messages = (changes: Record<string, StateValue>, page = DEMO_BYD_PAGE): string[] =>
			roomContentMessages(
				buildTilesPage(
					'T',
					'',
					[{ type: 'page', pageId: 'byd', slot: 0 }],
					() => undefined,
					undefined,
					() => pageTileInfo(page, getter(demo(changes)), new Date(), NO_DATA),
				),
				THEME,
			);
		const closed = messages({});
		expect(closed[0]).to.equal('rm~t~0~0~~~~text~0~S');
		expect(closed.join()).to.include('~SEALION').and.include('~72%').and.include('~312 km');
		expect(closed.slice(-2)).to.deep.equal([
			`dr~b~32~141~118~8~${THEME.tileAlt}~4`,
			`dr~b~32~141~85~8~${THEME.ok}~4`,
		]);
		// a lock only when the car is open, or when the page asks for the PIN
		const symbols = (entries: string[]): string[] =>
			['lock', 'lock-open'].filter(name => entries.some(entry => entry.endsWith(`~${symbolGlyph(name)}`)));
		expect(symbols(closed)).to.deep.equal([]);
		expect(symbols(messages({ 'status.leftFrontDoorLock': 1 }))).to.deep.equal(['lock-open']);
		expect(symbols(messages({}, { ...DEMO_BYD_PAGE, pin: true }))).to.deep.equal(['lock']);
		expect(messages(CHARGING)[0]).to.equal('rm~t~0~1~~~~text~0~S');
		expect(messages({ 'status.elecPercent': 1 }).pop()).to.equal(`dr~b~32~141~8~8~${CHARGE_RED}~4`);
		expect(messages({ 'status.leftFrontDoor': 1 }).find(entry => entry.endsWith('Tür offen'))).to.include(
			`~${CHARGE_RED}~`,
		);
		const nothing = messages({ 'status.elecPercent': null });
		expect(nothing.join()).to.include('keine Daten');
		expect(nothing.pop()).to.equal(`dr~b~32~141~118~8~${THEME.tileAlt}~4`);
		expect(carTile({ levelId: 'x' }, () => 50).charge).to.deep.equal({
			level: 50,
			low: false,
			alert: false,
			unlocked: false,
		});
	});

	it('is kept in the settings', () => {
		const pages = [DEMO_CAR_PAGE, DEMO_BYD_PAGE];
		expect(JSON.parse(JSON.stringify(parsePages(serializePages(pages)).pages))).to.deep.equal(pages);
		expect(pageSymbol(DEMO_CAR_PAGE)).to.equal('car-electric');
	});

	it('lives in the dev-server: takes commands, charges and drives', () => {
		const now: Record<string, unknown> = Object.fromEntries(
			DEMO_STATES.filter(({ name }) => name.startsWith(`${DEMO_CAR_FOLDER}.`)).map(({ name, def }) => [
				name.slice(DEMO_CAR_FOLDER.length + 1),
				def,
			]),
		);
		Object.assign(now, { 'remote.climate': true, 'remote.lock': false, 'remote.findCar': true });
		const seen = new Set<unknown>();
		for (let second = 0; second < 3600; second++) {
			Object.assign(now, demoCarStep(now, second));
			seen.add(now['status.chargeState']);
			expect(now['status.elecPercent']).to.be.within(59, 80);
		}
		expect(seen).to.deep.equal(new Set([0, 1]));
		expect(now).to.include({ 'status.airRunState': 1, 'status.leftFrontDoorLock': 1, 'remote.findCar': false });
	});
});
