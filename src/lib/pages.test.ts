import { expect } from 'chai';
import { iconOf, DEFAULT_PAGES, parsePages, readSecrets, serializePages, withSecret } from './pages';

describe('pages', () => {
	it('keeps the passwords apart by page and drops empty ones', () => {
		const one = withSecret('', 'a', 'geheim');
		expect(readSecrets(one)).to.deep.equal({ a: 'geheim' });
		const two = withSecret(one, 'b', 'x');
		expect(readSecrets(two)).to.deep.equal({ a: 'geheim', b: 'x' });
		expect(withSecret(withSecret(two, 'b', ''), 'a', '')).to.equal('');
		expect(readSecrets('kaputt')).to.deep.equal({});
		expect(readSecrets(undefined)).to.deep.equal({});
	});

	it('keeps the settings of a network page and shows the wifi symbol', () => {
		const network = { downId: 'a.b', ssid: 'Gast' };
		const { pages } = parsePages(JSON.stringify([{ id: 'n', name: 'N', type: 'network', network }]));
		expect(pages[0].network).to.deep.equal(network);
		expect(iconOf(pages[0])).to.equal('wifi');
	});

	it('keeps the players of a music page and shows the note symbol', () => {
		const players = [{ name: 'Bad', titleId: 'a.b' }];
		const { pages } = parsePages(JSON.stringify([{ id: 'm', name: 'M', type: 'music', music: { players } }]));
		expect(pages[0].music?.players).to.deep.equal(players);
		expect(iconOf(pages[0])).to.equal('note');
	});

	it('keeps the PIN switch of a page and the long press of the service page', () => {
		const { pages } = parsePages(
			JSON.stringify([{ id: 's', name: 'S', type: 'service', pin: true, longPress: true }]),
		);
		expect(pages[0]).to.include({ pin: true, longPress: true });
	});

	it('keeps the settings of a screen page', () => {
		const screen = { stateId: 'a.b', scene: [{ id: 'c', value: 1 }] };
		const { pages } = parsePages(JSON.stringify([{ id: 'l', name: 'L', type: 'screen', screen }]));
		expect(pages[0].screen).to.deep.equal(screen);
	});

	it('keeps the shutters of a shutter page', () => {
		const items = [{ name: 'Bad', levelId: 'a.b' }];
		const { pages } = parsePages(JSON.stringify([{ id: 'r', name: 'R', type: 'shutters', shutters: { items } }]));
		expect(pages[0].shutters?.items).to.deep.equal(items);
		const empty = parsePages(JSON.stringify([{ id: 'r', name: 'R', type: 'shutters' }]));
		expect(empty.pages[0].shutters?.items).to.deep.equal([]);
	});

	it('gives the default pages for empty settings', () => {
		expect(parsePages('').pages).to.equal(DEFAULT_PAGES);
		expect(parsePages('[]').pages).to.deep.equal([]);
	});

	it('reads tile and trash pages', () => {
		const { pages, error } = parsePages(
			JSON.stringify([
				{
					id: 'a',
					name: 'GERÄTE',
					type: 'tiles',
					tiles: [{ type: 'light', ids: ['x.y'] }, { type: 'nonsense' }],
				},
				{ name: 'MÜLL', type: 'trash', trash: { instance: 1, rows: 3 }, menu: false },
			]),
		);
		expect(error).to.equal(undefined);
		expect(pages[0].tiles).to.deep.equal([{ type: 'light', ids: ['x.y'] }]);
		expect(pages[1]).to.deep.equal({
			id: 'seite2',
			name: 'MÜLL',
			type: 'trash',
			menu: false,
			trash: { instance: 1, rows: 3 },
		});
	});

	it('makes ids unique and reports bad settings', () => {
		const { pages } = parsePages('[{"id":"a","name":"1","type":"tiles"},{"id":"a","name":"2","type":"tiles"}]');
		expect(pages.map(page => page.id)).to.deep.equal(['a', 'a_']);
		expect(parsePages('[{"name":"x","type":"foo"}]').error).to.match(/page 1/);
		// a page of a newer version does not take the others with it
		const mixed = parsePages('[{"id":"a","name":"A","type":"alarm"},{"id":"n","name":"N","type":"new"}]');
		expect(mixed.pages.map(page => page.id)).to.deep.equal(['a']);
		expect(mixed.error).to.match(/page 2/);
		expect(parsePages('{').error).to.be.a('string');
	});

	it('writes one page per line', () => {
		const text = serializePages(DEFAULT_PAGES);
		expect(parsePages(text).pages).to.deep.equal(DEFAULT_PAGES);
	});
});
