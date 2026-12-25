import { expect } from 'chai';
import { setLanguage } from './i18n';
import { DEMO_CHART_PAGE, DEMO_NETWORK_PAGE, PAGE_ICONS, PAGE_TYPES, type PageConfig } from './pages';
import { pageStatus, pageTileInfo } from './pagestatus';
import { DEFAULT_THEME, hexToRgb565 } from './protocol';
import { FONT, textWidth, themeOf } from './draw';
import { buildTilesPage, pageTileTexts, roomContentMessages, type PageTileInfo } from './roompage';
import { symbolGlyph } from './symbols';

const NO_DATA = { points: () => [], schedule: () => [] };

describe('page status', () => {
	before(() => setLanguage('de'));

	it('has a symbol and a text for every type, also without data', () => {
		for (const type of PAGE_TYPES) {
			const page: PageConfig = { id: 'p', name: 'P', type };
			const { icon, status, attention } = pageStatus(page, () => undefined, new Date(), NO_DATA);
			expect(icon, type).to.be.within(0, PAGE_ICONS.length - 1);
			expect(status, type).to.not.equal('');
			expect(attention, type).to.equal(false);
		}
	});

	it('uses the values and the data of the page', () => {
		const offline = pageStatus(DEMO_NETWORK_PAGE, () => false, new Date(), NO_DATA);
		expect(offline).to.include({ status: 'offline', attention: true });
		const chart = pageStatus(DEMO_CHART_PAGE, () => undefined, new Date(), {
			...NO_DATA,
			points: () => [{ label: '08h', value: 1.5 }],
		});
		expect(chart.status).to.contain('1,5');
	});

	const tilePage = (info: PageTileInfo, slot = 4): ReturnType<typeof buildTilesPage> =>
		buildTilesPage(
			'T',
			'',
			[{ type: 'page', pageId: 'p', slot }],
			() => undefined,
			undefined,
			() => info,
		);

	it('puts symbol, name and status on a page tile', () => {
		const page: PageConfig = { id: 'n', name: 'Netz', type: 'network', network: { onlineId: 'o' } };
		const info = pageTileInfo(page, () => true, new Date(), NO_DATA);
		expect(info).to.deep.equal({
			name: 'Netz',
			symbol: 'wifi',
			status: 'online',
			attention: 'none',
			mark: 'chevron-right',
		});
		const messages = roomContentMessages(tilePage(info), themeOf());
		expect(messages[0]).to.equal('rm~t~4~0~~~~text~0~S');
		expect(messages[1].endsWith(symbolGlyph('wifi')!)).to.equal(true);
		expect(messages.slice(3).map(message => message.split('~').pop())).to.deep.equal(['NETZ', 'online']);
		// lower row of the panel: y 188
		expect(messages[3]).to.match(/^dr~t~181~230~126~24~/);
	});

	it('is filled when the page wants attention, red for an alarm', () => {
		const offline = pageTileInfo(
			{ id: 'n', name: 'N', type: 'network', network: { onlineId: 'o' } },
			() => false,
			new Date(),
			NO_DATA,
		);
		expect(offline.attention).to.equal('accent');
		expect(roomContentMessages(tilePage(offline), themeOf())[0]).to.equal('rm~t~4~1~~~~text~0~S');
		const alarm = pageTileInfo(
			{ id: 'a', name: 'A', type: 'alarm', alarm: { triggeredId: 't' } },
			() => true,
			new Date(),
			NO_DATA,
		);
		expect(alarm.attention).to.equal('alarm');
		const messages = roomContentMessages(tilePage(alarm), themeOf());
		expect(messages[0]).to.equal('rm~t~4~0~~~~text~0~S');
		expect(messages[1]).to.equal(`dr~b~169~188~142~116~${themeOf().alarm}~15`);
		expect(messages[4].split('~')[6]).to.equal(String(hexToRgb565(DEFAULT_THEME.text)));
	});

	it('shows the lock for the PIN and a page that is gone', () => {
		expect(pageTileInfo({ id: 's', name: 'S', type: 'service' }, () => null, new Date(), NO_DATA).mark).to.equal(
			'lock',
		);
		const gone = pageTileInfo(undefined, () => null, new Date(), NO_DATA);
		expect(gone.status).to.equal('Seite fehlt');
		expect(gone.mark).to.equal(undefined);
		expect(tilePage(gone).tiles[0].label).to.equal('SEITE');
	});

	it('keeps every status inside the tile, a long one in two lines', () => {
		const lines = (status: string): string[] => {
			const tile = tilePage({ name: 'MÜLL', symbol: 'trash-can', status, attention: 'none', mark: 'lock' })
				.tiles[0];
			const texts = pageTileTexts(tile, tile.page!).filter(entry => entry.ink === 'soft');
			for (const text of texts) {
				expect(textWidth(text.text, text.font), text.text).to.be.at.most(126);
				expect(text.y + text.h).to.be.at.most(304);
			}
			return texts.map(text => `${text.font}:${text.text}`);
		};
		expect(lines('in 3 T: Restmüll')).to.deep.equal([`${FONT.text}:in 3 T: Restmüll`]);
		expect(lines('morgen: Gelber Sack')).to.deep.equal([`${FONT.text}:morgen:`, `${FONT.text}:Gelber Sack`]);
		const long = lines('morgen: Gelber Sack + Restmüll + Biotonne + Papier');
		expect(long).to.have.length(2);
		expect(long[1].endsWith('.')).to.equal(true);
		expect(lines('EinSehrLangesWortOhneLeerzeichenAmStück')).to.have.length(1);
		for (const type of PAGE_TYPES) {
			lines(pageTileInfo({ id: 'p', name: 'P', type }, () => undefined, new Date(), NO_DATA).status);
		}
	});
});
