import React, { useEffect, useMemo, useState } from 'react';
import { themeOf, type DrawnPage, type StateValue } from '../../../src/lib/draw';
import {
	buildEnergyView,
	energyFlow,
	energyMoves,
	energyParts,
	energyWord,
	historyIdOf,
	powerText,
	skyAt,
	type EnergyScene,
	type Sky,
} from '../../../src/lib/energypage';
import { t } from '../../../src/lib/i18n';
import {
	ENERGY_VIEWS,
	HERO_COLORS,
	type EnergyConfig,
	type EnergyPart,
	type EnergyView,
	type HeroColor,
	type PageConfig,
} from '../../../src/lib/pages';
import { buildEnergyPage } from '../../../src/lib/powerpage';
import { symbolGlyph, type SymbolName } from '../../../src/lib/symbols';
import BoxesPreview from './boxes-preview';
import DrawnPreview from './drawn-preview';
import EditorHeader from './editor-header';
import IdField from './id-field';
import { useDayHours, useLive, useNow, usePosition } from './live';
import NumberField from './number-field';
import { pageTypeLabel } from './page-types';
import PreviewFrame from './preview-frame';
import Segments from './segments';
import Switch from './switch';
import TextField from './text-field';

interface Props {
	page: PageConfig;
	/** all pages, a device can open one */
	pages: PageConfig[];
	accent: string;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}

/** what can be chosen: the devices, in the look "grid" the cards of that page */
type Element = EnergyPart | 'phases' | 'today' | 'cost';

const DEVICES: EnergyPart[] = ['pv', 'battery', 'grid', 'house', 'car'];
const GRID_ELEMENTS: Element[] = ['grid', 'phases', 'today', 'cost'];

const ELEMENTS: Record<Element, { readonly label: string; symbol?: SymbolName }> = {
	pv: {
		get label(): string {
			return t('Sonne');
		},
		symbol: 'solar-panel',
	},
	battery: {
		get label(): string {
			return t('Speicher');
		},
		symbol: 'battery',
	},
	grid: {
		get label(): string {
			return t('Netz');
		},
		symbol: 'transmission-tower',
	},
	house: {
		get label(): string {
			return t('Haus');
		},
		symbol: 'home',
	},
	car: {
		get label(): string {
			return t('Auto');
		},
		symbol: 'car-electric',
	},
	phases: {
		get label(): string {
			return t('Phasen');
		},
	},
	today: {
		get label(): string {
			return t('Heute');
		},
	},
	cost: {
		get label(): string {
			return t('Kosten');
		},
	},
};

const VIEW_LABELS: Record<EnergyView, string> = {
	get house(): string {
		return t('Haus');
	},
	get flow(): string {
		return t('Energiefluss');
	},
	get tiles(): string {
		return t('Kacheln mit Tagesverlauf');
	},
	get grid(): string {
		return t('Netz und Phasen');
	},
};

const HERO_LABELS: Record<HeroColor, string> = {
	get accent(): string {
		return t('Akzentfarbe');
	},
	get ok(): string {
		return t('Grün');
	},
	get warn(): string {
		return t('Gelb');
	},
	get info(): string {
		return t('Blau');
	},
};

/** the dashes move as often as on the panel */
const STEP_MS = 1000;

/** an example with everything, for the small pictures of the looks */
const EXAMPLE: EnergyConfig = {
	pvId: 'pv',
	batteryId: 'battery',
	socId: 'soc',
	gridId: 'grid',
	carId: 'car',
	pvTodayId: 'pvToday',
	todayId: 'today',
	carTodayId: 'carToday',
	feedTodayId: 'feedToday',
	history: 'history.0',
	price: 0.32,
	phases: [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }],
};
const EXAMPLE_VALUES: Record<string, number> = {
	pv: 6420,
	battery: 2140,
	soc: 72,
	grid: -600,
	car: 3200,
	pvToday: 21.4,
	today: 9.6,
	carToday: 12.8,
	feedToday: 6.2,
	l1: 1240,
	l2: 620,
	l3: 2100,
};
const EXAMPLE_HOURS = [0, 0, 0, 0, 0, 0, 150, 700, 1800, 3300, 4700, 5800, 6400, 6100, 5200, 3900];

/**
 * Which element each box of the look "grid" belongs to, in the order of powerpage.ts.
 *
 * @param config settings
 */
function gridElements(config: EnergyConfig): Element[] {
	const phases = (config.phases ?? []).filter(phase => phase.id).slice(0, 3);
	return [
		'grid',
		...(phases.length > 0 ? (['phases', ...phases.map(() => 'phases')] as Element[]) : []),
		...(config.todayId ? (['today'] as Element[]) : []),
		...(config.costId || config.price !== undefined ? (['cost'] as Element[]) : []),
	];
}

/**
 * The page of the example in one look.
 *
 * @param props settings of the element
 * @param props.view the look
 * @param props.accent accent color of the panel
 */
function LookPicture(props: { view: EnergyView; accent: string }): React.JSX.Element {
	const { view, accent } = props;
	const config = { ...EXAMPLE, view };
	const get = (id: string): StateValue | undefined => EXAMPLE_VALUES[id];
	return view === 'grid' ? (
		<BoxesPreview
			page={buildEnergyPage(config, get)}
			elements={gridElements(config)}
			selected={undefined}
			configured={() => true}
		/>
	) : (
		<DrawnPreview page={buildEnergyView(themeOf(accent), t('ENERGIE'), config, get, { hours: EXAMPLE_HOURS })} />
	);
}

/**
 * The looks as small pictures.
 *
 * @param props settings of the element
 * @param props.view chosen look
 * @param props.accent accent color of the panel
 * @param props.onChange handler
 */
function LookPicker(props: {
	view: EnergyView;
	accent: string;
	onChange: (view: EnergyView) => void;
}): React.JSX.Element {
	const { accent } = props;
	const language = t('Haus');
	const pictures = useMemo(
		() =>
			ENERGY_VIEWS.map(view => (
				<LookPicture
					key={view}
					view={view}
					accent={accent}
				/>
			)),
		// the text changes with the language, the pictures have to be drawn again then
		[accent, language],
	);
	return (
		<div
			className="ns-looks"
			role="group"
			aria-label={t('Darstellung')}
		>
			{ENERGY_VIEWS.map((view, i) => (
				<button
					key={view}
					type="button"
					aria-pressed={view === props.view}
					className={view === props.view ? 'on' : ''}
					onClick={() => props.onChange(view)}
				>
					<span aria-hidden="true">{pictures[i]}</span>
					{VIEW_LABELS[view]}
				</button>
			))}
		</div>
	);
}

/**
 * The drawn page; its devices are clicked to set them up.
 *
 * @param props settings of the element
 * @param props.page the page, with a place to tap for every device
 * @param props.round the devices are circles
 * @param props.selected chosen device
 * @param props.configured is the device set up (otherwise it is dim)
 * @param props.onSelect click handler
 */
function DevicesPreview(props: {
	page: DrawnPage;
	round: boolean;
	selected: Element;
	configured: (part: EnergyPart) => boolean;
	onSelect: (part: EnergyPart) => void;
}): React.JSX.Element {
	return (
		<DrawnPreview page={props.page}>
			{props.page.hits.map(({ rect: [x, y, w, h], action }) => {
				const part = action.slice('open:'.length) as EnergyPart;
				return (
					<rect
						key={part}
						data-part={part}
						className={`ns-device${part === props.selected ? ' on' : ''}${props.configured(part) ? '' : ' off'}`}
						x={x}
						y={y}
						width={w}
						height={h}
						rx={props.round ? w / 2 : 12}
						onClick={() => props.onSelect(part)}
					>
						<title>{ELEMENTS[part].label}</title>
					</rect>
				);
			})}
		</DrawnPreview>
	);
}

/**
 * Energy page: the look, and every device with its datapoints. A device is chosen in the preview or in the row below.
 *
 * @param props page and change handlers
 */
export default function EnergyEditor(props: Props): React.JSX.Element {
	const { page, pages, onPick } = props;
	const config: EnergyConfig = page.energy ?? {};
	const patch = (changes: Partial<EnergyConfig>): void => props.onPatch({ energy: { ...config, ...changes } });
	const live = useLive();
	const now = useNow();
	const position = usePosition();
	const hours = useDayHours(historyIdOf(config), config.history);
	const [sky, setSky] = useState<Sky | ''>('');
	const [asPanel, setAsPanel] = useState(false);
	const [chosen, setChosen] = useState<Element>('grid');
	const [step, setStep] = useState(0);
	const moves = energyMoves(config);
	useEffect(() => {
		if (!moves) {
			return undefined;
		}
		const timer = setInterval(() => setStep(old => old + 1), STEP_MS);
		return () => clearInterval(timer);
	}, [moves]);

	const view = config.view ?? 'grid';
	const isGrid = view === 'grid';
	const elements: Element[] = isGrid ? GRID_ELEMENTS : DEVICES;
	// another look has other elements: the closest one stays chosen
	const selected: Element = elements.includes(chosen)
		? chosen
		: isGrid
			? chosen === 'house'
				? 'today'
				: 'grid'
			: chosen === 'phases'
				? 'grid'
				: 'house';

	const linked = pages.find(entry => entry.id === config.links?.car);
	const wallbox = linked?.type === 'wallbox' ? (linked.wallbox ?? {}) : undefined;
	const flow = energyFlow(config, live, wallbox);
	const parts = energyParts(config, wallbox);
	const phases = config.phases ?? [];
	const hasPhases = phases.some(phase => phase.id);
	const configured = (element: Element): boolean => {
		switch (element) {
			case 'house':
				return !!config.houseId || parts.pv || parts.grid;
			case 'phases':
				return hasPhases;
			case 'today':
				return !!config.todayId;
			case 'cost':
				return !!config.costId || config.price !== undefined;
			default:
				return parts[element];
		}
	};

	/** the page with all devices; the ones without a datapoint have no value */
	const full: EnergyConfig = asPanel
		? config
		: {
				...config,
				pvId: config.pvId || '#',
				gridId: config.gridId || '#',
				carId: config.carId || (wallbox ? undefined : '#'),
				...(parts.battery ? {} : { batteryId: '#', socId: '#' }),
				...(isGrid && {
					phases: hasPhases ? phases : [{ id: '#' }, { id: '#' }, { id: '#' }],
					todayId: config.todayId || '#',
					costId: config.costId || (config.price === undefined ? '#' : undefined),
				}),
			};
	const get = (id: string): StateValue | undefined => (id === '#' ? undefined : live(id));
	const scene: EnergyScene = { step, hours, wallbox, flow, sky: sky || skyAt(now, position) };
	const everywhere = Object.fromEntries(DEVICES.map(part => [part, part]));

	const idField = (
		label: string,
		key:
			| 'pvId'
			| 'batteryId'
			| 'socId'
			| 'gridId'
			| 'houseId'
			| 'carId'
			| 'pvTodayId'
			| 'todayId'
			| 'carTodayId'
			| 'feedTodayId'
			| 'costId',
		help?: string,
	): React.JSX.Element => (
		<IdField
			label={label}
			value={config[key]}
			onChange={id => patch({ [key]: id || undefined })}
			onPick={onPick}
			help={help}
		/>
	);
	const linkField = (part: EnergyPart, help?: string): React.JSX.Element => {
		const value = config.links?.[part] ?? '';
		return (
			<label className="ns-field">
				{t('Antippen öffnet (optional)')}
				<select
					value={value}
					onChange={e => patch({ links: { ...config.links, [part]: e.target.value || undefined } })}
				>
					<option value="">{t('keine')}</option>
					{pages
						.filter(entry => entry.id !== page.id)
						.map(entry => (
							<option
								key={entry.id}
								value={entry.id}
							>
								{`${entry.name} (${pageTypeLabel(entry.type)})`}
							</option>
						))}
				</select>
				{help && <small>{help}</small>}
				{value && !pages.some(entry => entry.id === value) && (
					<small className="ns-warn">
						{t('⚠ Diese Seite gibt es nicht mehr. Bitte eine andere wählen.')}
					</small>
				)}
			</label>
		);
	};
	/** which way the power flows while the datapoint is above 0, with the value of now to compare */
	const signField = (part: 'battery' | 'grid', plus: string, minus: string): React.JSX.Element => {
		const key = part === 'battery' ? 'batteryInvert' : 'gridInvert';
		const id = part === 'battery' ? config.batteryId : config.gridId;
		const value = id ? live(id) : undefined;
		return (
			<div className="ns-field">
				<span>{t('Positiver Wert heißt')}</span>
				<Segments
					label={t('Positiver Wert heißt')}
					value={config[key] ? 'minus' : 'plus'}
					options={[
						['plus', plus],
						['minus', minus],
					]}
					onChange={choice => patch({ [key]: choice === 'minus' || undefined })}
				/>
				{flow[part] !== undefined && (
					<small>
						{t('Jetzt: %s = %s', `${String(value)} ${config.powerUnit ?? 'W'}`, energyWord(flow, part))}
					</small>
				)}
			</div>
		);
	};
	const setPhase = (i: number, change: { name?: string; id?: string }): void => {
		const next = [0, 1, 2].map(n => phases[n] ?? { id: '' });
		next[i] = { ...next[i], ...change };
		// an empty phase in front keeps its place, or the others would move up while typing
		while (next.length > 0 && !next[next.length - 1].id && !next[next.length - 1].name) {
			next.pop();
		}
		patch({ phases: next });
	};

	const form = (): React.JSX.Element => {
		switch (selected) {
			case 'pv':
				return (
					<>
						{idField(t('Leistung der PV-Anlage'), 'pvId')}
						{idField(t('Heute erzeugt in kWh (optional)'), 'pvTodayId')}
						{linkField('pv')}
					</>
				);
			case 'battery':
				return (
					<>
						{idField(t('Leistung des Speichers'), 'batteryId')}
						{signField('battery', t('lädt'), t('liefert'))}
						{idField(t('Ladestand in %'), 'socId')}
						{linkField('battery')}
					</>
				);
			case 'grid':
				return (
					<>
						{idField(t('Leistung am Netzanschluss'), 'gridId')}
						{signField('grid', t('Bezug'), t('Einspeisung'))}
						{isGrid ? (
							<label className="ns-field">
								{t('Farbe der Kachel')}
								<select
									value={config.color ?? 'warn'}
									onChange={e => patch({ color: e.target.value as HeroColor })}
								>
									{HERO_COLORS.map(color => (
										<option
											key={color}
											value={color}
										>
											{HERO_LABELS[color]}
										</option>
									))}
								</select>
							</label>
						) : (
							<>
								{idField(t('Heute eingespeist in kWh (optional)'), 'feedTodayId')}
								{linkField('grid')}
							</>
						)}
					</>
				);
			case 'house':
				return (
					<>
						{idField(
							t('Verbrauch des Hauses (optional)'),
							'houseId',
							t('Leer = wird aus Sonne, Netz, Speicher und Auto berechnet.'),
						)}
						{idField(t('Heute verbraucht in kWh (optional)'), 'todayId')}
						{linkField('house')}
						{config.houseId && (
							<Switch
								label={t('Verbrauch enthält das Auto')}
								help={t('Dann wird die Ladeleistung abgezogen, damit das Auto nicht doppelt zählt.')}
								on={!!config.houseWithCar}
								onChange={on => patch({ houseWithCar: on || undefined })}
							/>
						)}
					</>
				);
			case 'car':
				return (
					<>
						{idField(
							t('Ladeleistung'),
							'carId',
							wallbox && !config.carId ? t('Leer = die Leistung der Wallbox-Seite.') : undefined,
						)}
						{idField(t('Heute geladen in kWh (optional)'), 'carTodayId')}
						{linkField('car', t('Von einer Wallbox-Seite kommen auch Leistung und Zustand.'))}
					</>
				);
			case 'phases':
				return (
					<>
						{[0, 1, 2].map(i => (
							<IdField
								key={`id${i}`}
								label={t('Phase %s: Leistung', i + 1)}
								value={phases[i]?.id}
								onChange={id => setPhase(i, { id })}
								onPick={onPick}
							/>
						))}
						{[0, 1, 2].map(i => (
							<TextField
								key={`name${i}`}
								label={t('Phase %s: Name', i + 1)}
								value={phases[i]?.name}
								limit={6}
								hard
								placeholder={`L${i + 1}`}
								onChange={name => setPhase(i, { name })}
							/>
						))}
						<label className="ns-field">
							{t('Watt für einen vollen Balken')}
							<NumberField
								value={config.phaseMax ?? 3700}
								min={100}
								onCommit={value => patch({ phaseMax: value ?? 3700 })}
							/>
						</label>
					</>
				);
			case 'today':
				return idField(t('Verbrauch heute in kWh'), 'todayId');
			default:
				return (
					<>
						{idField(t('Kosten heute (Zahl, optional)'), 'costId')}
						<label className="ns-field">
							{t('Preis je kWh (rechnet die Kosten, wenn kein Datenpunkt)')}
							<NumberField
								value={config.price}
								min={0}
								optional
								placeholder={t('z. B. 0,32')}
								onCommit={value => patch({ price: value })}
							/>
						</label>
						<TextField
							label={t('Währung nach den Kosten')}
							value={config.currency ?? 'EUR'}
							limit={4}
							hard
							help={t('Die Panel-Schriften haben kein Euro-Zeichen, darum „EUR“.')}
							onChange={currency => patch({ currency })}
						/>
					</>
				);
		}
	};
	/** value of a device for the row and the head, only the devices have one */
	const valueOf = (element: Element): string =>
		element === 'phases' || element === 'today' || element === 'cost'
			? ''
			: element === 'battery' && !config.batteryId
				? `${flow.soc ?? '--'} %`
				: powerText(flow[element]);
	const wordOf = (element: Element): string => {
		if (element === 'phases' || element === 'today' || element === 'cost') {
			return '';
		}
		if (element === 'battery' && !config.batteryId) {
			return flow.soc === undefined ? t('keine Daten') : '';
		}
		return element === 'house' && flow.house !== undefined && !config.houseId
			? t('berechnet')
			: energyWord(flow, element);
	};

	return (
		<div>
			<EditorHeader
				title={t('Seite: %s', page.name)}
				onBack={props.onBack}
			/>
			<div className="ns-editor">
				<div className="ns-energy-top">
					<PreviewFrame>
						<div className="ns-energy-preview">
							<div>
								<Segments
									label={t('Vorschau')}
									value={asPanel ? 'panel' : 'all'}
									options={[
										['all', t('Alle Geräte')],
										['panel', t('Wie am Panel')],
									]}
									onChange={choice => setAsPanel(choice === 'panel')}
								/>
								<small>
									{asPanel
										? t('Genau so sieht es am Panel aus.')
										: t('Blass = noch kein Datenpunkt, fehlt am Panel.')}
								</small>
							</div>
							{isGrid ? (
								<BoxesPreview
									page={buildEnergyPage(full, get)}
									elements={gridElements(full)}
									selected={selected}
									configured={element => asPanel || configured(element)}
									onSelect={setChosen}
								/>
							) : (
								<DevicesPreview
									page={buildEnergyView(
										themeOf(props.accent),
										page.name,
										{ ...full, links: everywhere },
										get,
										scene,
									)}
									round={view === 'flow'}
									selected={selected}
									configured={part => asPanel || configured(part)}
									onSelect={setChosen}
								/>
							)}
						</div>
					</PreviewFrame>
					<div className="ns-props">
						<h3>{t('Darstellung')}</h3>
						<LookPicker
							view={view}
							accent={props.accent}
							onChange={choice => patch({ view: choice })}
						/>
						{(view === 'house' || view === 'flow') && (
							<Switch
								label={t('Striche bewegen')}
								help={t('Ruckelt das Panel dabei, hier ausschalten.')}
								on={config.motion !== false}
								onChange={on => patch({ motion: on ? undefined : false })}
							/>
						)}
						{view === 'house' && (
							<label className="ns-field">
								{t('Himmel in der Vorschau')}
								<select
									value={sky}
									onChange={e => setSky(e.target.value as Sky | '')}
								>
									<option value="">{t('wie jetzt')}</option>
									<option value="day">{t('Tag')}</option>
									<option value="dusk">{t('Dämmerung')}</option>
									<option value="night">{t('Nacht')}</option>
								</select>
								<small>{t('Am Panel richtet er sich nach dem Sonnenstand.')}</small>
							</label>
						)}
						{view === 'tiles' && (
							<TextField
								label={t('Instanz für den Tagesverlauf (optional)')}
								value={config.history}
								limit={40}
								placeholder="history.0"
								help={t(
									'history, influxdb oder sql. Die Leistung der Sonne muss dort aufgezeichnet werden, ohne Sonne die von Haus oder Netz.',
								)}
								onChange={value => patch({ history: value.trim() || undefined })}
							/>
						)}
						<label className="ns-field">
							{t('Einheit der Leistungen')}
							<select
								value={config.powerUnit ?? 'W'}
								onChange={e => patch({ powerUnit: e.target.value === 'kW' ? 'kW' : undefined })}
							>
								<option value="W">W</option>
								<option value="kW">kW</option>
							</select>
							<small>{t('Gilt für alle Datenpunkte dieser Seite.')}</small>
						</label>
					</div>
				</div>
				<div className="ns-props">
					<div
						className="ns-list"
						role="group"
						aria-label={t('Element wählen')}
					>
						{elements.map(element => (
							<button
								key={element}
								type="button"
								aria-pressed={element === selected}
								className={element === selected ? 'on' : ''}
								onClick={() => setChosen(element)}
							>
								{!isGrid && (
									<span
										className="ns-mdi"
										aria-hidden="true"
									>
										{symbolGlyph(ELEMENTS[element].symbol ?? '')}
									</span>
								)}
								{ELEMENTS[element].label}
								{configured(element) ? (
									valueOf(element) && <small>{valueOf(element)}</small>
								) : (
									<small className="ns-warn">{t('fehlt')}</small>
								)}
							</button>
						))}
					</div>
					<div className="ns-props-head">
						<h3>{ELEMENTS[selected].label}</h3>
						<small className="ns-reason">
							{configured(selected)
								? [valueOf(selected), wordOf(selected)].filter(Boolean).join(' · ')
								: t('Noch nicht eingestellt: auf dem Panel fehlt dieses Element.')}
						</small>
					</div>
					<div className="ns-fields">{form()}</div>
				</div>
			</div>
		</div>
	);
}
