import { expect } from 'chai';
import {
	groupOf,
	newPanel,
	nextPanelId,
	panelProblems,
	panelsOf,
	routeChanges,
	settingsFor,
	unsavedSections,
	withOwnGroup,
} from './panelconfig';

describe('panelconfig', () => {
	it('takes the settings from before the panel list as first panel', () => {
		const [panel, ...rest] = panelsOf({ panelTopic: 'flur', button1Target: '2', button1State: 'a.b' });
		expect(rest).to.have.length(0);
		expect(panel).to.include({ id: 'panel1', topic: 'flur', button1Target: '2', button1State: 'a.b' });
		expect(panel.startPage).to.equal('plan');
	});

	it('prefers the panel list and fills missing fields', () => {
		const panels = panelsOf({ panelTopic: 'alt', panels: [{ id: 'panel2', topic: 'neu' }] });
		expect(panels).to.have.length(1);
		expect(panels[0]).to.include({ id: 'panel2', topic: 'neu', startPage: 'plan' });
	});

	it('assigns settings to their area', () => {
		expect(groupOf('rooms')).to.equal('plan');
		expect(groupOf('accent')).to.equal('display');
		expect(groupOf('homeAfter')).to.equal('display');
		expect(groupOf('weatherDays')).to.equal('weather');
		expect(groupOf('mqttUrl')).to.equal(undefined);
	});

	it('copies the shared settings when an area becomes own, and forgets them when it is shared again', () => {
		const native = { planTitle: 'HAUS', floors: ['EG'], rooms: 'x' };
		const panel = panelsOf({ panels: [{ id: 'panel1' }] })[0];
		const own = withOwnGroup(native, panel, 'plan', true);
		expect(own.own.plan).to.deep.equal(native);
		expect(own.own.plan?.floors).to.not.equal(native.floors);
		expect(withOwnGroup(native, own, 'plan', false).own.plan).to.equal(undefined);
	});

	it('covers the shared settings only in own areas', () => {
		const panel = panelsOf({ panels: [{ id: 'panel1', own: { display: { accent: '#00FF00' } } }] })[0];
		const settings = settingsFor({ accent: '#FF0000', planTitle: 'HAUS' }, panel);
		expect(settings).to.include({ accent: '#00FF00', planTitle: 'HAUS' });
	});

	it('stores changes of an own area in the panel', () => {
		const panels = panelsOf({ panels: [{ id: 'panel1', own: { plan: { planTitle: 'A' } } }, { id: 'panel2' }] });
		const changes = routeChanges(panels, 'panel1', [
			['planTitle', 'B'],
			['accent', '#123456'],
		]);
		expect(changes[0]).to.deep.equal(['accent', '#123456']);
		expect(changes[1][0]).to.equal('panels');
		expect(changes[1][1][0].own.plan.planTitle).to.equal('B');
		expect(changes[1][1][1].own).to.deep.equal({});
	});

	it('stores everything else in the shared settings', () => {
		const panels = panelsOf({ panels: [{ id: 'panel1' }] });
		expect(routeChanges(panels, 'panel1', [['planTitle', 'B']])).to.deep.equal([['planTitle', 'B']]);
		expect(routeChanges(panels, undefined, [['planTitle', 'B']])).to.deep.equal([['planTitle', 'B']]);
	});

	it('finds a free id and copies a panel without its topic', () => {
		const panels = panelsOf({ panels: [{ id: 'panel1', name: 'Flur', topic: 'flur' }, { id: 'panel3' }] });
		expect(nextPanelId(panels)).to.equal('panel2');
		const copy = newPanel(panels, panels[0]);
		expect(copy).to.include({ id: 'panel2', name: 'Flur Kopie', topic: '' });
	});

	it('names panels without a topic and the later one of a doubled topic', () => {
		const panels = panelsOf({
			panels: [
				{ id: 'a', topic: 'x' },
				{ id: 'b', topic: 'x' },
				{ id: 'c', topic: '' },
				{ id: 'd', topic: 'y' },
			],
		});
		expect(Object.keys(panelProblems(panels))).to.deep.equal(['b', 'c']);
	});

	describe('unsavedSections', () => {
		const panel = { id: 'panel1', name: 'Flur', topic: 'flur', own: {} };
		it('is empty without changes', () => {
			expect(
				unsavedSections({ accent: '#f00', panels: [panel] }, { accent: '#f00', panels: [panel] }),
			).to.deep.equal([]);
		});
		it('finds the section of a shared setting', () => {
			expect(
				unsavedSections({ accent: '#f00', mqttUrl: 'a', pages: '[]' }, { accent: '#0f0', mqttUrl: 'a' }),
			).to.have.members(['display', 'pages']);
			expect(unsavedSections({ mqttPassword: 'x' }, {})).to.deep.equal(['connection']);
		});
		it('counts own settings of a panel for their area', () => {
			const own = { ...panel, own: { pages: { pages: '[1]' } } };
			const changed = { ...panel, own: { pages: { pages: '[2]' } } };
			expect(unsavedSections({ panels: [changed] }, { panels: [own] })).to.deep.equal(['pages']);
		});
		it('counts name, new panels and switching own settings for "panels"', () => {
			expect(unsavedSections({ panels: [{ ...panel, name: 'Bad' }] }, { panels: [panel] })).to.deep.equal([
				'panels',
			]);
			expect(unsavedSections({ panels: [panel, { ...panel, id: 'panel2' }] }, { panels: [panel] })).to.deep.equal(
				['panels'],
			);
			expect(
				unsavedSections({ panels: [{ ...panel, own: { plan: { rooms: '[]' } } }] }, { panels: [panel] }),
			).to.have.members(['plan', 'panels']);
		});
	});

	it('gives new panels the usual touch correction and leaves the others alone', () => {
		expect(panelsOf({})[0].touchX).to.equal(-36);
		const saved = panelsOf({ panels: [{ id: 'flur' }] });
		expect(saved[0].touchX).to.equal(undefined);
		expect(newPanel(saved).touchX).to.equal(-36);
		expect(newPanel(saved, { ...saved[0], touchX: -20 }).touchX).to.equal(-20);
	});
});
