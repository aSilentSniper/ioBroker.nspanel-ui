import { expect } from 'chai';
import { alarmMode, alarmNeedsPin, alarmStatus, alarmWrites, buildAlarmPage } from './alarmpage';
import { buildChartPage, chartStatus, historyPoints, parseChartJson } from './chartpage';
import { buildClimatePage, climateIds, climateStatus, climateWrites } from './climatepage';
import { buildDetail, detailKind, detailWrites, tapOpensDetail, timerClock } from './detailpage';
import {
	Canvas,
	drawnHeaderMessage,
	drawnTapAt,
	fit,
	hexToHue,
	hueToHex,
	isBackTap,
	textWidth,
	themeOf,
	wrap,
} from './draw';
import type { RoomTileConfig } from './floorplan';
import {
	buildNoticePage,
	enqueueNotice,
	MAX_BEEPS,
	parseNotice,
	parseRules,
	ruleMatches,
	ruleNotice,
	type Notice,
} from './notice';
import type { AlarmConfig, ClimateConfig } from './pages';
import { DEMO_CLIMATE_PAGE, DEMO_DETAILS_PAGE, parsePages } from './pages';
import { TILE_TYPES } from './floorplan';
import { setLanguage } from './i18n';
import { buildTile, roomContentMessages, tileAt, tileTexts } from './roompage';
import {
	buildScheduleDetail,
	buildSchedulePage,
	dueWrites,
	parseScheduleChanges,
	scheduleChange,
	scheduleItems,
	scheduleStatus,
} from './schedulepage';
import { symbolGlyph, SYMBOLS } from './symbols';

const THEME = themeOf();

/** every message of a page */
function all(page: { groups: string[][] }): string[] {
	return page.groups.flat();
}

/** stays inside the safe area of the panel */
function expectSafe(page: { groups: string[][] }): void {
	for (const message of all(page)) {
		const [, kind, a, b, c] = message.split('~').map(Number.parseFloat);
		const type = message.split('~')[1];
		expect(kind, message).to.be.NaN;
		if (type === 'l') {
			expect(a, message).to.be.within(20, 460);
			expect(c, message).to.be.within(20, 460);
		} else {
			expect(a, message).to.be.at.least(20);
			expect(a + c, message).to.be.at.most(460);
			expect(b + Number(message.split('~')[5]), message).to.be.at.most(304);
		}
	}
}

describe('drawing', () => {
	it('sends the shapes of the panel', () => {
		const canvas = new Canvas(THEME);
		canvas.fill(20, 64, 10, 10, 5).box(20, 64, 10, 10, 7, 4).line(20, 64, 30, 70, 9);
		canvas.text(20, 64, 100, 20, 'A~B', { font: 5, color: 1, bg: 2, align: 2 });
		expect(all(canvas.build('t'))).to.deep.equal([
			'dr~f~20~64~10~10~5',
			'dr~b~20~64~10~10~7~4',
			'dr~l~20~64~30~70~9',
			'dr~t~20~64~100~20~1~2~5~2~A-B',
		]);
	});

	it('gives small buttons a hit area of 44 x 44 pixels', () => {
		const canvas = new Canvas(THEME);
		canvas.button(100, 100, 68, 38, 'AN', 'switch');
		const page = canvas.build('t');
		expect(page.hits[0].rect).to.deep.equal([100, 97, 68, 44]);
		expect(drawnTapAt(page, 130, 98)?.action).to.equal('switch');
	});

	it('keeps parts apart, so a change redraws only its part', () => {
		const canvas = new Canvas(THEME);
		canvas.fill(0, 0, 1, 1, 1).part().fill(0, 0, 2, 2, 2);
		expect(canvas.build('t').groups).to.have.length(2);
	});

	it('finds what a tap hits, the upper one first, and how far along', () => {
		const canvas = new Canvas(THEME);
		canvas.hit(20, 64, 101, 20, 'bar').hit(40, 64, 10, 20, 'top');
		const page = canvas.build('t');
		expect(drawnTapAt(page, 45, 70)?.action).to.equal('top');
		expect(drawnTapAt(page, 70, 70)).to.deep.equal({ action: 'bar', ratio: 0.5 });
		expect(drawnTapAt(page, 200, 70)).to.equal(undefined);
		expect(isBackTap(30, 30)).to.equal(true);
		expect(isBackTap(100, 30)).to.equal(true);
		expect(isBackTap(130, 30)).to.equal(false);
	});

	it('shortens and wraps text', () => {
		expect(fit('kurz', 100, 5)).to.equal('kurz');
		expect(fit('ein viel zu langer Text', 45, 5)).to.equal('ein vi.');
		// "…" turns into three dots before measuring, the panel gets no more than fits
		const letters = fit('x'.repeat(100), 100, 5).length;
		expect(textWidth(fit(`${'a'.repeat(letters - 1)}…`, 100, 5), 5)).to.be.at.most(100);
		expect(wrap('eins zwei drei', 9, 2)).to.deep.equal(['eins zwei', 'drei']);
	});

	it('converts colors', () => {
		expect(hueToHex(0)).to.equal('#ff0000');
		expect(hueToHex(120)).to.equal('#00ff00');
		expect(hexToHue('#0000ff')).to.equal(240);
		expect(hexToHue('kaputt')).to.equal(undefined);
	});

	it('builds the header', () => {
		expect(drawnHeaderMessage({ title: 'A', chip: 'B', groups: [], hits: [] })).to.equal('rm~hdr~A~B');
	});
});

describe('tile details', () => {
	const light: RoomTileConfig = {
		type: 'light',
		ids: ['l'],
		dimId: 'd',
		dimMax: 254,
		ctId: 'c',
		ctMin: 2700,
		ctMax: 6500,
		colorId: 'h',
	};
	const values: Record<string, string | number | boolean> = { l: true, d: 127, c: 3000, h: 120 };
	const get = (id: string): string | number | boolean | undefined => values[id];

	it('knows which tile has which detail', () => {
		expect(detailKind({ type: 'light', ids: ['l'] })).to.equal(undefined);
		expect(detailKind(light)).to.equal('light');
		expect(detailKind({ type: 'shutter', id: 's' })).to.equal('shutter');
		expect(detailKind({ type: 'fan', id: 'f' })).to.equal(undefined);
		expect(tapOpensDetail({ type: 'lock' })).to.equal(true);
		expect(tapOpensDetail(light)).to.equal(false);
	});

	it('draws the light inside the safe area', () => {
		const page = buildDetail(THEME, light, get)!;
		expect(all(page).some(message => message.endsWith('50 %'))).to.equal(true);
		expect(all(page).some(message => message.endsWith('3000 K'))).to.equal(true);
	});

	it('sets brightness, color temperature and color', () => {
		expect(detailWrites(light, 'dim', 0.5, get)).to.deep.equal([{ id: 'd', value: 127 }]);
		expect(detailWrites(light, 'ct', 1, get)).to.deep.equal([{ id: 'c', value: 6500 }]);
		expect(detailWrites(light, 'color', 0.5, get)).to.deep.equal([{ id: 'h', value: 180 }]);
		expect(detailWrites({ ...light, colorMode: 'rgb' }, 'color', 0, get)).to.deep.equal([
			{ id: 'h', value: '#ff0000' },
		]);
		expect(detailWrites(light, 'toggle', 0, get)).to.deep.equal([{ id: 'l', value: false }]);
	});

	it('moves shutters and slats, also when they count the other way round', () => {
		const tile: RoomTileConfig = { type: 'shutter', id: 's', setId: 'g', tiltId: 't', stopId: 'x', invert: true };
		expect(detailWrites(tile, 'position', 0.3, () => 0)).to.deep.equal([{ id: 'g', value: 70 }]);
		expect(detailWrites(tile, 'tilt', 0.52, () => 0)).to.deep.equal([{ id: 't', value: 50 }]);
		expect(detailWrites(tile, 'hoch', 0, () => 0)).to.deep.equal([{ id: 'g', value: 0 }]);
		expect(detailWrites(tile, 'stopp', 0, () => 0)).to.deep.equal([{ id: 'x', value: true }]);
		expectSafe(buildDetail(THEME, tile, () => 40)!);
	});

	it('sets the fan steps or percent', () => {
		const tile: RoomTileConfig = { type: 'fan', id: 'f', speedId: 'v', speeds: 4, speedPercent: true };
		expect(detailWrites(tile, 'speed:2', 0, () => 0)).to.deep.equal([
			{ id: 'f', value: true },
			{ id: 'v', value: 50 },
		]);
		expect(detailWrites(tile, 'speed:0', 0, () => 0)).to.deep.equal([{ id: 'f', value: false }]);
		expectSafe(buildDetail(THEME, tile, () => 50)!);
	});

	it('keeps the type of a chosen value', () => {
		const tile: RoomTileConfig = { type: 'select', id: 's', options: [{ value: '2', label: 'ZWEI' }] };
		expect(detailWrites(tile, 'option:0', 0, () => 1)).to.deep.equal([{ id: 's', value: 2 }]);
		expect(detailWrites(tile, 'option:0', 0, () => 'a')).to.deep.equal([{ id: 's', value: '2' }]);
		expect(detailWrites(tile, 'option:5', 0, () => 'a')).to.deep.equal([]);
		expectSafe(buildDetail(THEME, tile, () => '2')!);
	});

	it('locks and opens', () => {
		const tile: RoomTileConfig = { type: 'lock', id: 'l', openId: 'o' };
		expect(detailWrites(tile, 'lock', 0, () => false)).to.deep.equal([{ id: 'l', value: true }]);
		expect(detailWrites(tile, 'unlock', 0, () => true)).to.deep.equal([{ id: 'l', value: false }]);
		expect(detailWrites(tile, 'open', 0, () => true)).to.deep.equal([{ id: 'o', value: true }]);
		expectSafe(buildDetail(THEME, tile, () => true)!);
	});

	it('shows a timer', () => {
		expect(timerClock(61.2)).to.equal('1:02');
		expect(timerClock(-3)).to.equal('0:00');
		expectSafe(buildDetail(THEME, { type: 'timer' }, () => undefined, { left: 90, running: true })!);
	});

	it('builds the new tiles', () => {
		const fan = buildTile({ type: 'fan', id: 'f', speedId: 'v' }, id => (id === 'f' ? true : 2));
		expect(fan).to.include({ big: 'AN', sub: 'Stufe 2', active: true });
		const lock = buildTile({ type: 'lock', id: 'l' }, () => false);
		expect(lock).to.include({ big: 'OFFEN', role: 'warn' });
		const select = buildTile({ type: 'select', id: 's', options: [{ value: 'a', label: 'EINS' }] }, () => 'a');
		expect(select.big).to.equal('EINS');
		expect(
			buildTile(
				{ type: 'timer' },
				() => undefined,
				() => '4:59',
			).active,
		).to.equal(true);
	});

	it('writes a long title or small text in a smaller font instead of cutting it off', () => {
		const tile = buildTile({ type: 'music', slot: 0, id: 'm', pageId: 'p', name: 'Arbeitsfläche' }, () => true);
		const messages = roomContentMessages({ title: '', chip: '', tiles: [tile] }, THEME);
		expect(messages[0]).to.equal('rm~t~0~0~~SPIELT~~text~0~L');
		expect(messages[1]).to.match(/^dr~t~32~72~126~24~\d+~\d+~5~0~ARBEITSFLÄCHE$/);
		expect(messages[2]).to.match(/^dr~t~32~148~126~24~\d+~\d+~5~0~Tippen: Steuerung$/);
	});

	it('shows every built-in text of the tiles in full', () => {
		for (const language of ['de', 'en']) {
			setLanguage(language);
			for (const type of TILE_TYPES) {
				for (const value of [true, false]) {
					for (const settings of [{}, { id: 'x', ids: ['x'] }, { id: 'x', ids: ['x', 'y'], pageId: 'p' }]) {
						const tile = buildTile({ type, slot: 0, ...settings }, () => value);
						const { label, value: big, sub } = tileTexts(tile);
						expect(label.text).to.equal(tile.label);
						expect(big.text).to.equal(tile.big);
						expect(sub?.text ?? '').to.equal(tile.buttons ? '' : tile.sub);
					}
				}
			}
		}
		setLanguage('de');
	});

	it('finds the tile under the finger, also on its buttons', () => {
		const tile = { ...buildTile({ type: 'shutter', slot: 4, id: 's' }, () => 50) };
		expect(tileAt([tile], 240, 240)).to.equal(4);
		expect(tileAt([tile], 30, 70)).to.equal(undefined);
	});

	it('puts the symbol behind its tile', () => {
		const tile = { ...buildTile({ type: 'light', slot: 0, ids: ['l'] }, () => true), icon: 'lightbulb' };
		const messages = roomContentMessages({ title: '', chip: '', tiles: [tile] }, THEME);
		expect(messages).to.have.length(2);
		expect(messages[0]).to.match(/^rm~t~0/);
		expect(messages[1]).to.match(/^dr~t~122~104~32~32~/);
	});

	it('makes room for the symbol, a long value goes first', () => {
		const tile = { ...buildTile({ type: 'value', slot: 0 }, () => undefined), icon: 'fan' };
		expect(roomContentMessages({ title: '', chip: '', tiles: [{ ...tile, big: 'UNTEN' }] }, THEME)[0]).to.match(
			/~S$/,
		);
		expect(roomContentMessages({ title: '', chip: '', tiles: [{ ...tile, big: 'OBEN' }] }, THEME)[0]).to.match(
			/~L$/,
		);
		expect(
			roomContentMessages({ title: '', chip: '', tiles: [{ ...tile, big: 'FERNSEHER AN' }] }, THEME).some(
				message => message.includes('~8~1~'),
			),
		).to.equal(false);
		const plain = { ...tile, big: 'UNTEN', icon: undefined };
		expect(roomContentMessages({ title: '', chip: '', tiles: [plain] }, THEME)[0]).to.match(/~L$/);
	});

	it('has a demo with details on every tile', () => {
		for (const tile of DEMO_DETAILS_PAGE.tiles ?? []) {
			expect(detailKind(tile), tile.type).to.not.equal(undefined);
			expectSafe(buildDetail(THEME, tile, () => 50)!);
		}
	});
});

describe('symbols', () => {
	it('gives every symbol its own letter that fits the protocol', () => {
		const glyphs = SYMBOLS.map(name => symbolGlyph(name)!);
		expect(new Set(glyphs).size).to.equal(SYMBOLS.length);
		for (const glyph of glyphs) {
			expect(glyph.charCodeAt(0)).to.be.below(256);
			expect('~|"\\ ').to.not.include(glyph);
		}
		expect(symbolGlyph('gibt-es-nicht')).to.equal(undefined);
	});
});

describe('climate page', () => {
	const config = DEMO_CLIMATE_PAGE.climate as ClimateConfig;
	const zone = config.zones![0];
	const values: Record<string, string | number | boolean> = {
		[zone.tempId!]: 21.5,
		[zone.setId!]: 22,
		[zone.modeId!]: 'eco',
		[zone.heatingId!]: true,
	};
	const get = (id: string): string | number | boolean | undefined => values[id];

	it('shows the circuit and steps through several', () => {
		const page = buildClimatePage(THEME, 'HEIZUNG', config, 0, get);
		expectSafe(page);
		expect(page.chip).to.equal('1 / 2');
		expect(page.title).to.equal('WOHNEN');
		expect(all(page).some(message => message.endsWith('HEIZT'))).to.equal(true);
		expect(all(page).some(message => message.endsWith('21,5°'))).to.equal(true);
		expect(drawnTapAt(page, 400, 30)?.action).to.equal('next');
	});

	it('changes the target inside its limits', () => {
		expect(climateWrites(config, 0, 'plus', get)).to.deep.equal([{ id: zone.setId, value: 22.5 }]);
		expect(climateWrites(config, 0, 'minus', () => 5)).to.deep.equal([{ id: zone.setId, value: 5 }]);
	});

	it('sets the mode', () => {
		expect(climateWrites(config, 0, 'mode:3', get)).to.deep.equal([{ id: zone.modeId, value: 'off' }]);
	});

	it('copes without a circuit and tells the menu', () => {
		expect(all(buildClimatePage(THEME, 'X', {}, 0, get)).join()).to.contain('Kein Heizkreis');
		expect(climateStatus(config, get).status).to.equal('21,5° / 22°');
		expect(climateIds(config)).to.include(zone.setId);
	});
});

describe('alarm page', () => {
	const config: AlarmConfig = { modeId: 'm', triggeredId: 't', values: { off: '0', away: '3' } };

	it('reads the mode with own values', () => {
		expect(alarmMode(config, () => 3)).to.equal('away');
		expect(alarmMode(config, () => '0')).to.equal('off');
		expect(alarmMode(config, () => 'night')).to.equal('night');
		expect(alarmMode(config, () => 'quatsch')).to.equal(undefined);
	});

	it('writes numbers to number datapoints', () => {
		expect(alarmWrites(config, 'away', () => 0)).to.deep.equal([{ id: 'm', value: 3 }]);
		expect(alarmWrites(config, 'home', () => 'x')).to.deep.equal([{ id: 'm', value: 'home' }]);
	});

	it('asks for the PIN when disarming', () => {
		expect(alarmNeedsPin(config, 'off')).to.equal(true);
		expect(alarmNeedsPin(config, 'away')).to.equal(false);
		expect(alarmNeedsPin({ ...config, pinToArm: true }, 'away')).to.equal(true);
	});

	it('shows an alarm', () => {
		const get = (id: string): string | boolean => (id === 't' ? true : '3');
		expect(alarmStatus(config, get)).to.deep.equal({ status: 'ALARM', attention: true });
		const page = buildAlarmPage(THEME, 'ALARM', config, get);
		expectSafe(page);
		expect(all(page).some(message => message.endsWith('~ALARM'))).to.equal(true);
		expect(drawnTapAt(page, 100, 190)?.action).to.equal('mode:off');
		expect(drawnTapAt(page, 300, 260)?.action).to.equal('mode:away');
	});
});

describe('chart page', () => {
	it('reads JSON in all forms', () => {
		expect(parseChartJson('[1,"2",null]').map(point => point.value)).to.deep.equal([1, 2]);
		expect(parseChartJson('[["a",1]]')).to.deep.equal([{ label: 'a', value: 1 }]);
		expect(parseChartJson([{ label: 'b', value: 2 }])).to.deep.equal([{ label: 'b', value: 2 }]);
		expect(parseChartJson('kaputt')).to.deep.equal([]);
		expect(parseChartJson('{}')).to.deep.equal([]);
	});

	it('averages history into steps and skips gaps', () => {
		const end = new Date(2026, 9, 31, 12).getTime();
		const hour = 3_600_000;
		const points = historyPoints(
			[
				{ ts: end - 2 * hour + 1, val: 10 },
				{ ts: end - 2 * hour + 2, val: 20 },
				{ ts: end - 1, val: 4 },
				{ ts: end - 30 * hour, val: 99 },
			],
			end,
			24,
			24,
		);
		expect(points.map(point => point.value)).to.deep.equal([15, 4]);
		expect(points[0].label).to.equal('10h');
	});

	it('draws columns and lines inside the safe area', () => {
		const points = Array.from({ length: 30 }, (_, i) => ({ label: `${i}h`, value: i - 5 }));
		const bars = buildChartPage(THEME, 'X', { id: 'a', unit: 'W' }, points, 2);
		expectSafe(bars);
		expect(bars.chip).to.equal('30 TAGE');
		const line = buildChartPage(THEME, 'X', { jsonId: 'a', kind: 'line' }, points, 0);
		expectSafe(line);
		expect(line.chip).to.equal('');
		expect(all(line).filter(message => message.startsWith('dr~l~')).length).to.be.above(50);
	});

	it('copes with equal values and without any', () => {
		expectSafe(buildChartPage(THEME, 'X', {}, [{ label: 'a', value: 0 }], 0));
		expect(all(buildChartPage(THEME, 'X', {}, [], 0)).join()).to.contain('Kein Datenpunkt');
		expect(chartStatus({ unit: 'W' }, [{ label: 'a', value: 1.5 }]).status).to.equal('1,5 W');
	});
});

describe('schedule page', () => {
	const config = {
		items: [
			{ name: 'Rollo', time: '07:00', days: [0, 1, 2, 3, 4], id: 'a', value: '100' },
			{ name: 'Licht', time: '18:30', id: 'b', value: 'true', active: false },
		],
	};

	it('runs what is due on the right day', () => {
		const monday = new Date(2026, 10, 2, 7, 0);
		const sunday = new Date(2026, 10, 1, 7, 0);
		expect(dueWrites(config.items, monday)).to.deep.equal([{ id: 'a', value: 100 }]);
		expect(dueWrites(config.items, sunday)).to.deep.equal([]);
		expect(dueWrites(config.items, new Date(2026, 10, 2, 18, 30))).to.deep.equal([]);
	});

	it('takes over what was changed on the panel', () => {
		const changes = parseScheduleChanges('{"z":{"1":{"active":true}}}');
		expect(scheduleItems('z', config, changes)[1].active).to.equal(true);
		expect(scheduleItems('y', config, changes)[1].active).to.equal(false);
		expect(parseScheduleChanges('kaputt')).to.deep.equal({});
	});

	it('shifts the time over midnight and changes days', () => {
		const item = { name: 'x', time: '23:45', id: 'a' };
		expect(scheduleChange(item, 'time:2')).to.deep.equal({ time: '00:00' });
		expect(scheduleChange({ ...item, time: '00:00' }, 'time:0')).to.deep.equal({ time: '23:00' });
		expect(scheduleChange(item, 'day:6').days).to.deep.equal([0, 1, 2, 3, 4, 5]);
		expect(scheduleChange({ ...item, days: [2] }, 'day:2')).to.deep.equal({});
		expect(scheduleChange(item, 'toggle')).to.deep.equal({ active: false });
	});

	it('names the next time', () => {
		expect(scheduleStatus(config.items, new Date(2026, 10, 2, 6, 0)).status).to.equal('nächste 07:00');
		expect(scheduleStatus([], new Date()).status).to.equal('keine aktiv');
	});

	it('draws list and detail inside the safe area', () => {
		const items = Array.from({ length: 5 }, (_, i) => ({ name: `R${i}`, time: '10:00', id: 'a' }));
		const page = buildSchedulePage(THEME, 'PLAN', items, 1);
		expectSafe(page);
		expect(page.chip).to.equal('2 / 2');
		const first = buildSchedulePage(THEME, 'PLAN', items, 0);
		expect(drawnTapAt(first, 410, 100)?.action).to.equal('switch:0');
		expect(drawnTapAt(first, 100, 100)?.action).to.equal('row:0');
		expectSafe(buildScheduleDetail(THEME, items[0]));
	});
});

describe('notices', () => {
	const notice = (title: string, level: Notice['level']): Notice => ({ title, text: '', level, beep: 0, timeout: 0 });

	it('reads text and JSON', () => {
		expect(parseNotice('Hallo')).to.include({ title: 'HINWEIS', text: 'Hallo', level: 'info' });
		expect(parseNotice('{"title":"T","text":"x","level":"alarm","beep":2}')).to.include({
			title: 'T',
			level: 'alarm',
			beep: 2,
		});
		expect(parseNotice('{kaputt')?.text).to.equal('{kaputt');
		expect(parseNotice('')).to.equal(undefined);
		expect(parseNotice(null)).to.equal(undefined);
	});

	it('limits the beeps', () => {
		expect(parseNotice('{"beep":500}')?.beep).to.equal(MAX_BEEPS);
		expect(ruleNotice({ id: 'a', when: 'true', title: 'T', beep: -3 }).beep).to.equal(0);
	});

	it('puts the important ones first and drops repeats', () => {
		let queue = enqueueNotice([], notice('a', 'info'));
		queue = enqueueNotice(queue, notice('b', 'info'));
		queue = enqueueNotice(queue, notice('c', 'alarm'));
		queue = enqueueNotice(queue, notice('a', 'info'));
		expect(queue.map(entry => entry.title)).to.deep.equal(['c', 'a', 'b']);
	});

	it('checks rules', () => {
		const rule = { id: 'a', title: 't' };
		expect(ruleMatches({ ...rule, when: 'true' }, true)).to.equal(true);
		expect(ruleMatches({ ...rule, when: 'false' }, null)).to.equal(false);
		expect(ruleMatches({ ...rule, when: 'above', value: '30' }, 31)).to.equal(true);
		expect(ruleMatches({ ...rule, when: 'below', value: '30' }, 31)).to.equal(false);
		expect(ruleMatches({ ...rule, when: 'equal', value: 'ON' }, 'ON')).to.equal(true);
		expect(parseRules([rule, { id: '', title: 'x' }, null])).to.have.length(1);
		expect(parseRules(undefined)).to.deep.equal([]);
	});

	it('draws the notice with the number of waiting ones', () => {
		const page = buildNoticePage(THEME, { ...notice('T', 'warn'), text: 'Die Waschmaschine ist fertig' }, 2);
		expectSafe(page);
		expect(page.chip).to.equal('+ 2');
		expect(drawnTapAt(page, 200, 270)?.action).to.equal('ok');
	});
});

describe('pages with drawn content', () => {
	it('keeps their settings', () => {
		const { pages } = parsePages(
			JSON.stringify([
				{ name: 'A', type: 'climate', climate: { zones: [{ name: 'x' }] }, symbol: 'fan' },
				{ name: 'B', type: 'alarm', alarm: { modeId: 'm' } },
				{ name: 'C', type: 'chart', chart: { id: 'c', unit: 'W' } },
				{ name: 'D', type: 'schedule', schedule: { items: [{ name: 'x', time: '10:00', id: 'a' }] } },
			]),
		);
		expect(pages[0].climate?.zones).to.have.length(1);
		expect(pages[0].symbol).to.equal('fan');
		expect(pages[1].alarm?.modeId).to.equal('m');
		expect(pages[2].chart?.unit).to.equal('W');
		expect(pages[3].schedule?.items).to.have.length(1);
	});
});
