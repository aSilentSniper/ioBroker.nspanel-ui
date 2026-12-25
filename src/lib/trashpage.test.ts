import { expect } from 'chai';
import {
	buildTrashPage,
	dateText,
	parseTrashEntries,
	rowName,
	trashDoneWrites,
	trashMessages,
	trashStatus,
	trashTapAt,
	whenText,
} from './trashpage';

// Tuesday 27.10.2026
const at = (hour: number, minute = 0): Date => new Date(2026, 9, 27, hour, minute);
const json = (entries: object[]): string => JSON.stringify(entries);
const entry = (name: string, daysLeft: number, extra: object = {}): object => ({
	name,
	daysLeft,
	nextDate: new Date(2026, 9, 27 + daysLeft).getTime(),
	_completed: false,
	_color: '#2764ba',
	...extra,
});

describe('trashpage', () => {
	it('describes days in short words', () => {
		expect(whenText(0)).to.equal('heute');
		expect(whenText(1)).to.equal('morgen');
		expect(whenText(5)).to.equal('in 5 T');
	});

	it('formats dates', () => {
		expect(dateText(at(12))).to.equal('Di 27.10.');
	});

	it('reads, filters and sorts the list', () => {
		const value = json([entry('Restmüll', 9), entry('Biotonne', 2), { name: 'kaputt' }]);
		expect(parseTrashEntries(value, undefined).map(row => row.name)).to.deep.equal(['Biotonne', 'Restmüll']);
		expect(parseTrashEntries(value, { types: ['restmüll'] }).map(row => row.name)).to.deep.equal(['Restmüll']);
		expect(parseTrashEntries('nonsense', undefined)).to.deep.equal([]);
		expect(parseTrashEntries(undefined, undefined)).to.deep.equal([]);
		expect(parseTrashEntries(json([entry('A', 0)]), undefined)[0].date).to.equal('Di 27.10.');
	});

	it('shows the card for tomorrow only from the reminder time on', () => {
		const value = json([entry('Gelber Sack', 1), entry('Biotonne', 2), entry('Papier', 6)]);
		expect(buildTrashPage(undefined, value, at(12)).card).to.equal(undefined);
		const page = buildTrashPage(undefined, value, at(18, 30));
		expect(page.title).to.equal('MÜLLABFUHR');
		expect(page.date).to.equal('Di 27.10.');
		expect(page.card).to.deep.include({
			top: 'MORGEN',
			title: 'GELBER SACK',
			sub: 'Mi 28.10. · bis 06:00 raus',
			button: 'Rausgestellt',
			action: 'completedTomorrow',
		});
		expect(page.rows.map(row => row.name)).to.deep.equal(['Biotonne', 'Papier']);
		expect(trashDoneWrites({ instance: 2 }, page)).to.deep.equal([
			{ id: 'trashschedule.2.type.completedTomorrow', value: true },
		]);
		expect(buildTrashPage({ remindFrom: '08:00' }, value, at(9)).card?.top).to.equal('MORGEN');
	});

	it('shows bins going out today at any time and joins several', () => {
		const value = json([entry('Biotonne', 0), entry('Papier', 0), entry('Rest', 3)]);
		const page = buildTrashPage(undefined, value, at(7));
		expect(page.card?.top).to.equal('HEUTE');
		expect(page.card?.title).to.equal('BIOTONNE + PAPIER');
		expect(page.card?.action).to.equal('completedToday');
	});

	it('has no card when done, switched off or nothing is due', () => {
		const value = json([entry('Biotonne', 0, { _completed: true }), entry('Papier', 4)]);
		expect(buildTrashPage(undefined, value, at(7)).card).to.equal(undefined);
		expect(buildTrashPage({ banner: false }, json([entry('A', 0)]), at(7)).card).to.equal(undefined);
		expect(buildTrashPage({ button: false }, json([entry('A', 0)]), at(7)).card?.button).to.equal('');
		expect(trashDoneWrites(undefined, buildTrashPage(undefined, json([]), at(7)))).to.deep.equal([]);
	});

	it('limits the rows to 3..4', () => {
		const value = json([1, 2, 3, 4, 5, 6].map(n => entry(`T${n}`, n + 3)));
		expect(buildTrashPage(undefined, value, at(7)).rows).to.have.length(4);
		expect(buildTrashPage({ rows: 3 }, value, at(7)).rows).to.have.length(3);
		expect(buildTrashPage({ rows: 1 }, value, at(7)).rows).to.have.length(3);
	});

	it('gives the menu status', () => {
		expect(trashStatus(undefined, json([entry('Gelber Sack', 1)]), at(19))).to.deep.equal({
			status: 'morgen: Gelber Sack',
			attention: true,
		});
		expect(trashStatus(undefined, json([entry('Gelber Sack', 1)]), at(10))).to.deep.equal({
			status: 'morgen: Gelber Sack',
			attention: false,
		});
		expect(trashStatus(undefined, undefined, at(10)).status).to.equal('keine Daten');
	});

	it('answers taps', () => {
		const page = buildTrashPage(undefined, json([entry('Biotonne', 0)]), at(7));
		expect(trashTapAt(page, 20, 20)).to.equal('back');
		expect(trashTapAt(page, 100, 270)).to.equal('done');
		expect(trashTapAt(page, 300, 200)).to.equal(undefined);
		expect(trashTapAt(buildTrashPage(undefined, json([entry('B', 5)]), at(7)), 100, 270)).to.equal(undefined);
	});

	it('gives the name all the room up to "when", then a smaller font, then shortens it', () => {
		expect(rowName('Restabfalltonne', 'in 5 T', 440)).to.deep.equal({
			text: 'Restabfalltonne',
			font: 4,
			width: 363,
		});
		expect(rowName('Papier', 'in 5 T', 240)).to.deep.equal({ text: 'Papier', font: 4, width: 163 });
		expect(rowName('Restabfalltonne 2', 'in 5 T', 220).font).to.equal(5);
		expect(rowName('Restabfalltonne hinten im Hof', 'in 5 T', 240).text.endsWith('.')).to.equal(true);
	});

	it('builds the messages', () => {
		const withCard = trashMessages(
			buildTrashPage(undefined, json([entry('Biotonne', 0), entry('Restmüll', 5)]), at(7)),
		);
		expect(withCard[1]).to.match(/^ls~c~\d+~HEUTE~BIOTONNE~Di 27\.10\. · heute raus~Rausgestellt~0$/);
		expect(withCard[2]).to.match(/^ls~r~220~64~240~\d+~Restmüll~So 01\.11\.~in 5 T~0~163~4$/);
		const full = trashMessages(buildTrashPage(undefined, json([entry('Restmüll', 5), entry('Papier', 7)]), at(7)));
		expect(full[1]).to.match(/^ls~r~20~64~440~\d+~Restmüll~So 01\.11\.~in 5 T~1~363~4$/);
		expect(full[2]).to.match(/^ls~r~20~124~/);
		expect(trashMessages({ title: 'X', date: '', rows: [] })).to.deep.equal([
			'fp~clr',
			'ls~e~Keine Termine gefunden',
		]);
	});
});
