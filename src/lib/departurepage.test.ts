import { expect } from 'chai';
import {
	buildDeparturesPage,
	departureChange,
	departuresHeaderMessage,
	departuresId,
	departureStops,
	destinationWidth,
	departuresMessages,
	departuresStatus,
	parseDepartures,
	productColor,
	wideChip,
} from './departurepage';
import { FONT, textWidth } from './draw';

const NOW = new Date(2026, 9, 27, 17, 0, 0);
const at = (minutes: number): string => new Date(NOW.getTime() + minutes * 60_000).toISOString();

// format of dbtimetables
const DB = JSON.stringify([
	{
		category: 'S',
		line: 'S 1',
		destination: 'Flughafen',
		plannedTime: at(11),
		actualTime: at(11),
		delayMinutes: 0,
		plannedPlatform: '4',
		platform: '4',
		cancelled: false,
	},
	{
		category: 'RE',
		line: 'RE 5',
		destination: 'Hauptbahnhof',
		plannedTime: at(3),
		actualTime: at(6),
		delayMinutes: 3,
		plannedPlatform: '2',
		platform: '2',
		cancelled: false,
	},
	{
		category: 'RB',
		line: 'RB 12',
		destination: 'Südring',
		plannedTime: at(24),
		actualTime: at(24),
		delayMinutes: 0,
		plannedPlatform: '',
		platform: '',
		cancelled: true,
	},
	{
		category: 'S',
		line: 'S 9',
		destination: 'Vorbei',
		plannedTime: at(-20),
		actualTime: at(-20),
		delayMinutes: 0,
		platform: '1',
		cancelled: false,
	},
]);

// format of public-transport (hafas-client)
const HAFAS = JSON.stringify([
	{
		line: { name: 'U7', product: 'subway' },
		direction: 'Rudow',
		plannedWhen: at(4),
		when: at(6),
		delay: 120,
		platform: '1',
		cancelled: false,
	},
	{
		line: { name: 'Bus 100', product: 'bus' },
		direction: 'Zoo',
		plannedWhen: at(130),
		when: at(130),
		delay: 0,
		cancelled: false,
	},
]);

describe('departure rows', () => {
	const ROW = 'ab~r~64~937~S5~Paderborn Hbf~Gleis 4 · 14:40~~6 min~0';

	it('sends only the cell when only the minutes change', () => {
		expect(departureChange(ROW, ROW.replace('6 min', '5 min'))).to.equal('ab~w~64~5 min~0');
	});

	it('sends the whole row when more changes', () => {
		expect(departureChange(ROW, ROW.replace('Paderborn', 'Hameln').replace('6 min', '5 min'))).to.equal(undefined);
		expect(departureChange(ROW, ROW.replace('~~6 min', '~+3~6 min'))).to.equal(undefined);
		expect(departureChange('fp~clr', ROW)).to.equal(undefined);
	});
});

describe('departurepage', () => {
	it('builds the datapoint id of both adapters', () => {
		expect(departuresId({ source: 'dbtimetables', instance: 1, station: '2' })).to.equal(
			'dbtimetables.1.DepartureTimetable2.JSON',
		);
		expect(departuresId({ source: 'public-transport', station: '900350163' })).to.equal(
			'public-transport.0.Stations.900350163.json',
		);
		expect(departuresId(undefined)).to.equal('dbtimetables.0.DepartureTimetable0.JSON');
	});

	it('reads dbtimetables: sorted, past ones dropped, delay and platform', () => {
		const rows = parseDepartures(DB, NOW);
		expect(rows.map(row => row.line)).to.deep.equal(['RE 5', 'S 1', 'RB 12']);
		expect(rows[0]).to.deep.include({
			direction: 'Hauptbahnhof',
			minutes: 6,
			delay: 3,
			when: '6 min',
			sub: 'Gleis 2 · 17:06',
			cancelled: false,
		});
		expect(rows[2]).to.deep.include({ cancelled: true, sub: 'Fällt aus' });
	});

	it('reads the HAFAS format of public-transport', () => {
		const rows = parseDepartures(HAFAS, NOW);
		expect(rows[0]).to.deep.include({ line: 'U7', direction: 'Rudow', minutes: 6, delay: 2 });
		expect(rows[1].when).to.equal('19:10');
		expect(rows[1].sub).to.equal('19:10');
	});

	it('reads a cancelled HAFAS trip without live time', () => {
		const value = JSON.stringify([
			{
				line: { name: 'S1', product: 'suburban' },
				direction: 'Wannsee',
				plannedWhen: at(9),
				when: null,
				delay: null,
				cancelled: true,
			},
		]);
		const [row] = parseDepartures(value, NOW);
		expect(row).to.deep.include({ line: 'S1', minutes: 9, cancelled: true, sub: 'Fällt aus' });
		expect(row.color).to.equal(productColor('S'));
	});

	it('survives broken input', () => {
		expect(parseDepartures('nonsense', NOW)).to.deep.equal([]);
		expect(parseDepartures(undefined, NOW)).to.deep.equal([]);
		expect(parseDepartures('[1,null,{"x":1}]', NOW)).to.deep.equal([]);
	});

	it('colors by product', () => {
		expect(productColor('S')).to.equal(productColor('suburban'));
		expect(productColor('RE')).to.not.equal(productColor('S'));
		expect(productColor('???')).to.be.a('number');
		// no usable product: the line name decides
		expect(productColor('', 'S5')).to.equal(productColor('S'));
		expect(productColor('', 'RE 5')).to.equal(productColor('RE'));
		expect(productColor('', 'U7')).to.not.equal(productColor('S'));
	});

	it('builds page and status', () => {
		const page = buildDeparturesPage({ label: 'Hauptbahnhof', rows: 2 }, DB, NOW);
		expect(page.title).to.equal('ABFAHRTEN');
		expect(page.chip).to.equal('ab Hauptbahnhof');
		expect(page.rows).to.have.length(3);
		expect(buildDeparturesPage(undefined, DB, NOW).rows).to.have.length(3);
		expect(departuresStatus(undefined, DB, NOW).status).to.equal('RE 5 in 6 min');
		expect(departuresStatus(undefined, '[]', NOW).status).to.equal('keine Abfahrt');
	});

	it('measures the destination for the line through it', () => {
		expect(destinationWidth('Südring')).to.equal(63);
		expect(destinationWidth('Hauptbahnhof')).to.equal(115);
		expect(destinationWidth('Paderborn Hbf')).to.equal(117);
		expect(destinationWidth('W'.repeat(30))).to.equal(206);
	});

	it('uses an own datapoint in place of the source', () => {
		expect(departuresId({ stateId: 'a.0.b', source: 'public-transport' })).to.equal('a.0.b');
	});

	it('builds the messages', () => {
		const m = departuresMessages(buildDeparturesPage(undefined, DB, NOW));
		expect(m[0]).to.equal('fp~clr');
		expect(m[1]).to.match(/^ab~r~64~\d+~RE 5~Hauptbahnhof~Gleis 2 · 17:06~\+3~6 min~0$/);
		expect(m[3]).to.match(/^ab~r~184~\d+~RB 12~Südring~Fällt aus~~24 min~1$/);
		expect(m[4]).to.equal('dr~f~102~201~63~2~42359');
		expect(m).to.have.length(5);
		expect(departuresMessages({ title: 'X', chip: '', rows: [] })).to.deep.equal([
			'fp~clr',
			'ab~e~Keine Abfahrten',
		]);
	});
});

describe('stops of the departure adapters', () => {
	it('finds the stops of public-transport by name, not their departures', () => {
		const stops = departureStops('public-transport', {
			'public-transport.0.Stations': { common: { name: 'Stations' } },
			'public-transport.0.Stations.900350163': { common: { name: { en: 'Market', de: 'Markt' } } },
			'public-transport.0.Stations.900350163.Departures_00': { common: { name: 'S1' } },
			'public-transport.1.Stations.de_03241_31': { common: { name: 'Am Rathaus' } },
			'public-transport.1.Stations.7': {},
		});
		expect(stops).to.deep.equal([
			{ instance: 1, station: '7', name: '7' },
			{ instance: 1, station: 'de_03241_31', name: 'Am Rathaus' },
			{ instance: 0, station: '900350163', name: 'Markt' },
		]);
		const [, , { instance, station }] = stops;
		expect(departuresId({ source: 'public-transport', instance, station })).to.equal(
			'public-transport.0.Stations.900350163.json',
		);
	});

	it('finds the boards of dbtimetables', () => {
		expect(
			departureStops('dbtimetables', {
				'dbtimetables.0.DepartureTimetable0': { common: { name: 'Departure Timetable #0 - Hauptbahnhof' } },
				'dbtimetables.0.DepartureTimetable0.0': { common: { name: 'S5' } },
				'dbtimetables.0.DepartureTimetable1': { common: { name: 'Departure Timetable #1' } },
			}),
		).to.deep.equal([
			{ instance: 0, station: '1', name: '1' },
			{ instance: 0, station: '0', name: 'Hauptbahnhof' },
		]);
	});
});

describe('name of the stop in the header', () => {
	const page = (label: string): ReturnType<typeof buildDeparturesPage> => buildDeparturesPage({ label }, DB, NOW);

	it('uses the chip of the panel for a short name', () => {
		expect(wideChip(page('Markt'))).to.equal(undefined);
		expect(departuresHeaderMessage(page('Markt'))).to.equal('rm~hdr~ABFAHRTEN~ab Markt');
		expect(departuresMessages(page('Markt'))[1]).to.match(/^ab~r~/);
	});

	it('grows to the left for a long one and never covers the title', () => {
		const long = page('Langenhagen Pferdemarkt');
		const chip = wideChip(long)!;
		expect(chip.text).to.equal('ab Langenhagen Pferdemarkt');
		expect(chip.x + chip.w).to.equal(460);
		expect(departuresHeaderMessage(long)).to.equal('rm~hdr~ABFAHRTEN~');
		const [, box, name] = departuresMessages(long);
		expect(box).to.match(new RegExp(`^dr~b~${chip.x}~16~${chip.w}~30~`));
		expect(name).to.include('ab Langenhagen Pferdemarkt');
		const endless = wideChip(page('W'.repeat(60)))!;
		expect(endless.x).to.be.greaterThan(74 + textWidth('ABFAHRTEN', FONT.num32));
		expect(endless.text.length).to.be.lessThan(60);
	});
});
