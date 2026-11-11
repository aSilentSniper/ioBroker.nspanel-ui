import { t } from '../../../src/lib/i18n';
import React, { useState } from 'react';
import type { EnergyConfig, HeroColor, PageConfig, WallboxConfig } from '../../../src/lib/pages';
import { HERO_COLORS } from '../../../src/lib/pages';
import { DEFAULT_THEME, INK_ON_COLOR } from '../../../src/lib/protocol';
import type { StateValue } from '../../../src/lib/roompage';
import { type Box, type BoxesPage, buildEnergyPage, buildWallboxPage } from '../../../src/lib/powerpage';
import EditorHeader from './editor-header';
import IdField from './id-field';
import NumberField from './number-field';
import PreviewFrame from './preview-frame';
import TextField from './text-field';
import PanelHeader from './panel-header';

interface Props {
	page: PageConfig;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)' };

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

/**
 * Example values so the preview shows every element without live data.
 *
 * @param page page settings
 * @returns getter for the sample value of a datapoint
 */
function sampleValues(page: PageConfig): (id: string) => StateValue {
	const values = new Map<string, StateValue>();
	const energy = page.energy;
	if (energy) {
		values.set(energy.gridId ?? '', 1284);
		(energy.phases ?? []).forEach((phase, i) => values.set(phase.id, [612, 418, 254][i] ?? 0));
		values.set(energy.todayId ?? '', 9.6);
		values.set(energy.costId ?? '', 3.07);
	}
	const wallbox = page.wallbox;
	if (wallbox) {
		const kilowatts = wallbox.powerUnit === 'kW';
		values.set(wallbox.powerId ?? '', kilowatts ? 7.4 : 7400);
		values.set(wallbox.chargingId ?? '', true);
		values.set(wallbox.connectedId ?? '', true);
		values.set(wallbox.energyId ?? '', 12.8);
		values.set(wallbox.durationId ?? '', wallbox.durationUnit === 's' ? 6120 : 102);
		values.set(wallbox.enableId ?? '', true);
	}
	return id => values.get(id) ?? null;
}

function roleColor(role: number): { fill: string; ink: string } {
	const fills = [C.accent, C.ok, C.warn, C.info, C.tile];
	return {
		fill: fills[role] ?? C.accent,
		ink: role === 4 ? C.text : role === 0 ? 'var(--panel-on-accent)' : INK_ON_COLOR,
	};
}

/**
 * Size of the big number. The panel font is much narrower than the one of the admin, here the number has to shrink
 * to leave the unit free.
 *
 * @param box the big tile
 * @param box.w width
 * @param box.value number
 * @param box.unit unit
 */
function heroFontSize(box: { w: number; value: string; unit: string }): number {
	const free = box.w - 28 - box.unit.length * 20 - 6;
	return Math.min(76, free / (box.value.length * 0.62));
}

function BoxShape(props: { box: Box }): React.JSX.Element {
	const { box } = props;
	if (box.kind === 'hero') {
		const { fill, ink } = roleColor(box.role);
		return (
			<g>
				<rect
					x={box.x}
					y={box.y}
					width={box.w}
					height={box.h}
					rx={16}
					fill={fill}
				/>
				<text
					x={box.x + 14}
					y={box.y + 28}
					fontSize={18}
					fontWeight={800}
					letterSpacing={1.5}
					fill={ink}
				>
					{box.label}
				</text>
				<text
					x={box.x + 14}
					y={box.y + box.h - 14}
					fontSize={heroFontSize(box)}
					fontWeight={800}
					fill={ink}
				>
					{box.value}
				</text>
				<text
					x={box.x + box.w - 14}
					y={box.y + box.h - 14}
					fontSize={28}
					fontWeight={800}
					fill={ink}
					textAnchor="end"
				>
					{box.unit}
				</text>
			</g>
		);
	}
	if (box.kind === 'card') {
		return (
			<g>
				<rect
					x={box.x}
					y={box.y}
					width={box.w}
					height={box.h}
					rx={16}
					fill={C.tile}
				/>
				<text
					x={box.x + 14}
					y={box.y + 26}
					fontSize={13}
					fontWeight={700}
					fill={C.muted}
				>
					{box.label}
				</text>
				<text
					x={box.x + 14}
					y={box.y + 58}
					fontSize={32}
					fontWeight={800}
					fill={C.text}
				>
					{box.value}
				</text>
			</g>
		);
	}
	if (box.kind === 'row') {
		return (
			<g>
				<text
					x={box.x}
					y={box.y + 14}
					fontSize={13}
					fontWeight={700}
					fill={C.muted}
				>
					{box.label}
				</text>
				<text
					x={box.x + box.w}
					y={box.y + 14}
					fontSize={13}
					fontWeight={700}
					fill={C.text}
					textAnchor="end"
				>
					{box.text}
				</text>
				<rect
					x={box.x}
					y={box.y + 22}
					width={box.w}
					height={6}
					rx={3}
					fill={C.tileAlt}
				/>
				<rect
					x={box.x}
					y={box.y + 22}
					width={(box.w * box.percent) / 100}
					height={6}
					rx={3}
					fill={C.text}
				/>
			</g>
		);
	}
	const { fill, ink } = roleColor(box.role);
	return (
		<g>
			<rect
				x={box.x}
				y={box.y}
				width={box.w}
				height={box.h}
				rx={16}
				fill={fill}
			/>
			<text
				x={box.x + box.w / 2}
				y={box.y + box.h / 2 + 10}
				fontSize={28}
				fontWeight={800}
				letterSpacing={2}
				fill={ink}
				textAnchor="middle"
			>
				{box.label}
			</text>
		</g>
	);
}

type Element = 'grid' | 'phases' | 'today' | 'cost' | 'power' | 'state' | 'energy' | 'duration' | 'button';

/** which element a box of the full page belongs to (same order as in powerpage.ts) */
const ENERGY_ELEMENTS: Element[] = ['grid', 'phases', 'phases', 'phases', 'phases', 'today', 'cost'];
const WALLBOX_ELEMENTS: Element[] = ['power', 'energy', 'duration', 'button'];

/** short names for the element list next to the preview (keyboard and screen readers) */
const ELEMENT_NAMES: Record<Element, string> = {
	get grid(): string {
		return t('Netzleistung');
	},
	get phases(): string {
		return t('Phasen');
	},
	get today(): string {
		return t('Heute');
	},
	get cost(): string {
		return t('Kosten');
	},
	get power(): string {
		return t('Ladeleistung');
	},
	get state(): string {
		return t('Verbunden');
	},
	get energy(): string {
		return t('Geladen');
	},
	get duration(): string {
		return t('Dauer');
	},
	get button(): string {
		return t('Laden erlauben');
	},
};

const ELEMENT_TITLES: Record<Element, string> = {
	get grid(): string {
		return t('Große Kachel: Netzleistung');
	},
	get phases(): string {
		return t('Phasen (Balken)');
	},
	get today(): string {
		return t('Karte: Verbrauch heute');
	},
	get cost(): string {
		return t('Karte: Kosten heute');
	},
	get power(): string {
		return t('Große Kachel: Ladeleistung');
	},
	get state(): string {
		return t('Anzeige oben rechts: Verbunden oder Kein Auto');
	},
	get energy(): string {
		return t('Karte: Geladen');
	},
	get duration(): string {
		return t('Karte: Dauer');
	},
	get button(): string {
		return t('Knopf: Laden erlauben');
	},
};

/** area of the chip in the header */
const CHIP_AREA = { x: 330, y: 16, w: 134, h: 34 };

/**
 * The page as on the panel (480 x 320): elements are clicked to configure them.
 *
 * @param props
 * @param props.page what the panel shows
 * @param props.elements element of each box
 * @param props.selected selected element
 * @param props.configured is the element set up (otherwise it is drawn dim)
 * @param props.onSelect click handler
 */
function BoxesPreview(props: {
	page: BoxesPage;
	elements: Element[];
	selected: Element;
	configured: (element: Element) => boolean;
	onSelect: (element: Element) => void;
}): React.JSX.Element {
	const { page, elements, selected, configured, onSelect } = props;
	// the frame of the selected element: the phase card for the bars, else the box itself
	const frameIndex = elements.findIndex(element => element === selected);
	const frameBox = frameIndex >= 0 ? page.boxes[frameIndex] : undefined;
	const frame =
		selected === 'state'
			? CHIP_AREA
			: frameBox && frameBox.kind !== 'row'
				? { x: frameBox.x, y: frameBox.y, w: frameBox.w, h: frameBox.h }
				: undefined;
	return (
		<svg
			viewBox="0 0 480 320"
			width={480}
			height={320}
			role="img"
			aria-label={t('Vorschau %s', page.title)}
			style={{ background: C.bg, display: 'block', fontFamily: 'Manrope, sans-serif', userSelect: 'none' }}
		>
			<PanelHeader title={page.title} />
			{page.chip && (
				<g
					style={{ cursor: 'pointer' }}
					opacity={configured('state') ? 1 : 0.4}
					onClick={() => onSelect('state')}
				>
					<rect
						x={CHIP_AREA.x}
						y={CHIP_AREA.y}
						width={CHIP_AREA.w}
						height={CHIP_AREA.h}
						fill="transparent"
					/>
					<text
						x={464}
						y={36}
						fontSize={13}
						fontWeight={700}
						fill={C.muted}
						textAnchor="end"
					>
						{page.chip}
					</text>
				</g>
			)}
			{page.boxes.map((box, i) => {
				const element = elements[i];
				return (
					<g
						key={i}
						style={{ cursor: 'pointer' }}
						opacity={configured(element) ? 1 : 0.4}
						onClick={() => onSelect(element)}
					>
						<BoxShape box={box} />
					</g>
				);
			})}
			{frame && (
				<rect
					x={frame.x - 2}
					y={frame.y - 2}
					width={frame.w + 4}
					height={frame.h + 4}
					rx={18}
					fill="none"
					stroke="var(--select)"
					strokeWidth={3}
					style={{ pointerEvents: 'none' }}
				/>
			)}
		</svg>
	);
}

/**
 * Preview and settings of the energy and the wallbox page.
 *
 * @param props page, change handler and datapoint picker
 */
export default function PowerEditor(props: Props): React.JSX.Element {
	const { page, onPatch, onPick } = props;
	const isEnergy = page.type === 'energy';
	const energy: EnergyConfig = page.energy ?? {};
	const wallbox: WallboxConfig = page.wallbox ?? {};
	const patchEnergy = (changes: Partial<EnergyConfig>): void => onPatch({ energy: { ...energy, ...changes } });
	const patchWallbox = (changes: Partial<WallboxConfig>): void => onPatch({ wallbox: { ...wallbox, ...changes } });
	const [selected, setSelected] = useState<Element>(isEnergy ? 'grid' : 'power');
	const phases = energy.phases ?? [];

	// the preview always shows every element; the ones without a datapoint are dim
	const fullEnergy: EnergyConfig = {
		...energy,
		gridId: energy.gridId || '#grid',
		phases: phases.length > 0 ? phases : [{ id: '#p1' }, { id: '#p2' }, { id: '#p3' }],
		todayId: energy.todayId || '#today',
		costId: energy.costId || (energy.price !== undefined ? undefined : '#cost'),
	};
	const fullWallbox: WallboxConfig = {
		...wallbox,
		powerId: wallbox.powerId || '#power',
		chargingId: wallbox.chargingId || '#charging',
		connectedId: wallbox.connectedId || '#connected',
		energyId: wallbox.energyId || '#kwh',
		durationId: wallbox.durationId || '#min',
		enableId: wallbox.enableId || '#enable',
	};
	const get = sampleValues({ ...page, energy: fullEnergy, wallbox: fullWallbox });
	const shown = isEnergy ? buildEnergyPage(fullEnergy, get) : buildWallboxPage(fullWallbox, get);
	const elements = isEnergy ? ENERGY_ELEMENTS : WALLBOX_ELEMENTS;
	// every element once, the chip of the wallbox in reading order after the big tile
	const choices: Element[] = isEnergy
		? ['grid', 'phases', 'today', 'cost']
		: ['power', 'state', 'energy', 'duration', 'button'];

	const configured = (element: Element): boolean => {
		switch (element) {
			case 'grid':
				return !!energy.gridId;
			case 'phases':
				return phases.length > 0;
			case 'today':
				return !!energy.todayId;
			case 'cost':
				return !!energy.costId || energy.price !== undefined;
			case 'power':
				return !!wallbox.powerId;
			case 'state':
				return !!wallbox.chargingId || !!wallbox.connectedId;
			case 'energy':
				return !!wallbox.energyId;
			case 'duration':
				return !!wallbox.durationId;
			default:
				return !!wallbox.enableId;
		}
	};

	const idField = (
		label: string,
		value: string | undefined,
		set: (id: string | undefined) => void,
	): React.JSX.Element => (
		<IdField
			label={label}
			value={value}
			onChange={id => set(id || undefined)}
			onPick={onPick}
		/>
	);

	const setPhase = (i: number, change: { name?: string; id?: string }): void => {
		const next = [0, 1, 2].map(n => phases[n] ?? { id: '' });
		next[i] = { ...next[i], ...change };
		patchEnergy({ phases: next.filter(phase => phase.id || phase.name) });
	};

	let form: React.JSX.Element;
	switch (selected) {
		case 'grid':
			form = (
				<>
					{idField(t('Netzleistung in Watt (negativ = Einspeisung)'), energy.gridId, id =>
						patchEnergy({ gridId: id }),
					)}
					<label className="ns-field">
						{t('Farbe der Kachel')}
						<select
							value={energy.color ?? 'warn'}
							onChange={e => patchEnergy({ color: e.target.value as HeroColor })}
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
				</>
			);
			break;
		case 'phases':
			form = (
				<>
					{[0, 1, 2].map(i => (
						<React.Fragment key={i}>
							{idField(t('Phase %s: Leistung in Watt', i + 1), phases[i]?.id, id =>
								setPhase(i, { id: id ?? '' }),
							)}
							<TextField
								label={t('Phase %s: Name', i + 1)}
								value={phases[i]?.name}
								limit={6}
								hard
								placeholder={`L${i + 1}`}
								onChange={name => setPhase(i, { name })}
							/>
						</React.Fragment>
					))}
					<label className="ns-field">
						{t('Watt für einen vollen Balken')}
						<NumberField
							value={energy.phaseMax ?? 3700}
							min={100}
							onCommit={value => patchEnergy({ phaseMax: value ?? 3700 })}
						/>
					</label>
				</>
			);
			break;
		case 'today':
			form = idField(t('Verbrauch heute in kWh'), energy.todayId, id => patchEnergy({ todayId: id }));
			break;
		case 'cost':
			form = (
				<>
					{idField(t('Kosten heute (Zahl, optional)'), energy.costId, id => patchEnergy({ costId: id }))}
					<label className="ns-field">
						{t('Preis je kWh (rechnet die Kosten, wenn kein Datenpunkt)')}
						<NumberField
							value={energy.price}
							min={0}
							optional
							placeholder={t('z. B. 0,32')}
							onCommit={value => patchEnergy({ price: value })}
						/>
					</label>
					<TextField
						label={t('Währung nach den Kosten')}
						value={energy.currency ?? 'EUR'}
						limit={4}
						hard
						help={t('Die Panel-Schriften haben kein Euro-Zeichen, darum „EUR“.')}
						onChange={currency => patchEnergy({ currency })}
					/>
				</>
			);
			break;
		case 'power':
			form = (
				<>
					{idField(t('Ladeleistung'), wallbox.powerId, id => patchWallbox({ powerId: id }))}
					<label className="ns-field">
						{t('Einheit der Ladeleistung')}
						<select
							value={wallbox.powerUnit ?? 'W'}
							onChange={e => patchWallbox({ powerUnit: e.target.value as 'W' | 'kW' })}
						>
							<option value="W">{t('Watt')}</option>
							<option value="kW">{t('Kilowatt')}</option>
						</select>
					</label>
				</>
			);
			break;
		case 'state':
			form = (
				<>
					{idField(t('Lädt (boolean, sonst gilt über 100 W)'), wallbox.chargingId, id =>
						patchWallbox({ chargingId: id }),
					)}
					{idField(t('Auto verbunden (boolean)'), wallbox.connectedId, id =>
						patchWallbox({ connectedId: id }),
					)}
				</>
			);
			break;
		case 'energy':
			form = idField(t('Geladen in kWh'), wallbox.energyId, id => patchWallbox({ energyId: id }));
			break;
		case 'duration':
			form = (
				<>
					{idField(t('Dauer des Ladevorgangs'), wallbox.durationId, id => patchWallbox({ durationId: id }))}
					<label className="ns-field">
						{t('Einheit der Dauer')}
						<select
							value={wallbox.durationUnit ?? 'min'}
							onChange={e => patchWallbox({ durationUnit: e.target.value as 'min' | 's' })}
						>
							<option value="min">{t('Minuten')}</option>
							<option value="s">{t('Sekunden')}</option>
						</select>
					</label>
				</>
			);
			break;
		default:
			form = idField(t('Laden erlaubt (boolean, der Knopf schaltet um)'), wallbox.enableId, id =>
				patchWallbox({ enableId: id }),
			);
	}

	return (
		<div>
			<EditorHeader
				title={t('Seite: %s', page.name)}
				onBack={props.onBack}
			/>
			<div className="ns-editor">
				<div>
					<PreviewFrame>
						<BoxesPreview
							page={shown}
							elements={elements}
							selected={selected}
							configured={configured}
							onSelect={setSelected}
						/>
					</PreviewFrame>
					<p className="ns-help">
						{t(
							'Element anklicken oder in der Liste wählen = Datenpunkt einstellen · blasse Elemente haben noch keinen Datenpunkt und fehlen auf dem Panel · Werte in der Vorschau sind Beispiele',
						)}
					</p>
				</div>
				<div className="ns-props">
					<div
						className="ns-list"
						role="group"
						aria-label={t('Element wählen')}
					>
						{choices.map(element => (
							<button
								key={element}
								type="button"
								aria-pressed={element === selected}
								className={element === selected ? 'on' : ''}
								onClick={() => setSelected(element)}
							>
								{ELEMENT_NAMES[element]}
								{!configured(element) && <small>{t('fehlt')}</small>}
							</button>
						))}
					</div>
					<h3>{ELEMENT_TITLES[selected]}</h3>
					{form}
					{!configured(selected) && (
						<p className="ns-hint">{t('Noch nicht eingestellt: auf dem Panel fehlt dieses Element.')}</p>
					)}
				</div>
			</div>
		</div>
	);
}
