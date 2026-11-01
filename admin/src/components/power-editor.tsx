import React, { useEffect, useState } from 'react';
import type { EnergyConfig, HeroColor, PageConfig, WallboxConfig } from '../../../src/lib/pages';
import { HERO_COLORS } from '../../../src/lib/pages';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import type { StateValue } from '../../../src/lib/roompage';
import { type Box, type BoxesPage, buildEnergyPage, buildWallboxPage } from '../../../src/lib/powerpage';

interface Props {
	page: PageConfig;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)' };

const HERO_LABELS: Record<HeroColor, string> = {
	accent: 'Akzentfarbe',
	ok: 'Grün',
	warn: 'Gelb',
	info: 'Blau',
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
		ink: role === 4 ? C.text : role === 0 ? 'var(--panel-on-accent)' : '#111111',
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

const ELEMENT_TITLES: Record<Element, string> = {
	grid: 'Große Kachel: Netzleistung',
	phases: 'Phasen (Balken)',
	today: 'Karte: Verbrauch heute',
	cost: 'Karte: Kosten heute',
	power: 'Große Kachel: Ladeleistung',
	state: 'Anzeige oben rechts: Verbunden oder Kein Auto',
	energy: 'Karte: Geladen',
	duration: 'Karte: Dauer',
	button: 'Knopf: Laden erlauben',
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
			aria-label={`Vorschau ${page.title}`}
			style={{ background: C.bg, display: 'block', fontFamily: 'Manrope, sans-serif', userSelect: 'none' }}
		>
			<rect
				x={16}
				y={14}
				width={44}
				height={36}
				rx={12}
				fill={C.tile}
			/>
			<path
				d="M41 25 L34 32 L41 39"
				fill="none"
				stroke={C.muted}
				strokeWidth={2.4}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			<text
				x={70}
				y={42}
				fontSize={30}
				fontWeight={800}
				fill={C.text}
				letterSpacing={1}
			>
				{page.title}
			</text>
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
					stroke="#3b82f6"
					strokeWidth={3}
					style={{ pointerEvents: 'none' }}
				/>
			)}
		</svg>
	);
}

/**
 * Number input you can type into: the text stays as typed, the value is taken over as soon as it is a valid number
 * (no jumping to the minimum while typing, no spin buttons).
 *
 * @param props
 * @param props.value current value, undefined when empty
 * @param props.min smallest allowed value
 * @param props.placeholder text when empty
 * @param props.onCommit called with the new value, undefined when emptied
 */
function NumberField(props: {
	value: number | undefined;
	min: number;
	placeholder?: string;
	onCommit: (value: number | undefined) => void;
}): React.JSX.Element {
	const { value, min, onCommit } = props;
	const [text, setText] = useState(value === undefined ? '' : String(value));
	const [editing, setEditing] = useState(false);
	// follow changes from outside (other element, undo) while not typing
	useEffect(() => {
		if (!editing) {
			setText(value === undefined ? '' : String(value));
		}
	}, [value, editing]);
	const parse = (input: string): number | undefined => {
		const number = Number(input.trim().replace(',', '.'));
		return input.trim() !== '' && Number.isFinite(number) && number >= min ? number : undefined;
	};
	return (
		<input
			type="text"
			inputMode="decimal"
			value={text}
			placeholder={props.placeholder}
			onFocus={() => setEditing(true)}
			onChange={e => {
				setText(e.target.value);
				const number = parse(e.target.value);
				if (number !== undefined) {
					onCommit(number);
				}
			}}
			onBlur={() => {
				setEditing(false);
				if (text.trim() === '') {
					onCommit(undefined);
				} else if (parse(text) === undefined) {
					setText(value === undefined ? '' : String(value));
				}
			}}
		/>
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
		<label className="ns-field">
			{label}
			<div className="ns-pick">
				<input
					value={value ?? ''}
					placeholder="kein Datenpunkt"
					onChange={e => set(e.target.value.trim() || undefined)}
				/>
				<button
					type="button"
					className="ns-btn"
					title="Datenpunkt wählen"
					onClick={() => onPick(value ?? '', id => set(id || undefined))}
				>
					…
				</button>
			</div>
		</label>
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
					{idField('Netzleistung in Watt (negativ = Einspeisung)', energy.gridId, id =>
						patchEnergy({ gridId: id }),
					)}
					<label className="ns-field">
						Farbe der Kachel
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
							{idField(`Phase ${i + 1}: Leistung in Watt`, phases[i]?.id, id =>
								setPhase(i, { id: id ?? '' }),
							)}
							<label className="ns-field">
								{`Phase ${i + 1}: Name`}
								<input
									value={phases[i]?.name ?? ''}
									maxLength={6}
									placeholder={`L${i + 1}`}
									onChange={e => setPhase(i, { name: e.target.value })}
								/>
							</label>
						</React.Fragment>
					))}
					<label className="ns-field">
						Watt für einen vollen Balken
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
			form = idField('Verbrauch heute in kWh', energy.todayId, id => patchEnergy({ todayId: id }));
			break;
		case 'cost':
			form = (
				<>
					{idField('Kosten heute (Zahl, optional)', energy.costId, id => patchEnergy({ costId: id }))}
					<label className="ns-field">
						Preis je kWh (rechnet die Kosten, wenn kein Datenpunkt)
						<NumberField
							value={energy.price}
							min={0}
							placeholder="z. B. 0,32"
							onCommit={value => patchEnergy({ price: value })}
						/>
					</label>
					<label className="ns-field">
						Währung nach den Kosten
						<input
							value={energy.currency ?? 'EUR'}
							maxLength={4}
							onChange={e => patchEnergy({ currency: e.target.value })}
						/>
						<small>Die Panel-Schriften haben kein Euro-Zeichen, darum „EUR“.</small>
					</label>
				</>
			);
			break;
		case 'power':
			form = (
				<>
					{idField('Ladeleistung', wallbox.powerId, id => patchWallbox({ powerId: id }))}
					<label className="ns-field">
						Einheit der Ladeleistung
						<select
							value={wallbox.powerUnit ?? 'W'}
							onChange={e => patchWallbox({ powerUnit: e.target.value as 'W' | 'kW' })}
						>
							<option value="W">Watt</option>
							<option value="kW">Kilowatt</option>
						</select>
					</label>
				</>
			);
			break;
		case 'state':
			form = (
				<>
					{idField('Lädt (boolean, sonst gilt über 100 W)', wallbox.chargingId, id =>
						patchWallbox({ chargingId: id }),
					)}
					{idField('Auto verbunden (boolean)', wallbox.connectedId, id => patchWallbox({ connectedId: id }))}
				</>
			);
			break;
		case 'energy':
			form = idField('Geladen in kWh', wallbox.energyId, id => patchWallbox({ energyId: id }));
			break;
		case 'duration':
			form = (
				<>
					{idField('Dauer des Ladevorgangs', wallbox.durationId, id => patchWallbox({ durationId: id }))}
					<label className="ns-field">
						Einheit der Dauer
						<select
							value={wallbox.durationUnit ?? 'min'}
							onChange={e => patchWallbox({ durationUnit: e.target.value as 'min' | 's' })}
						>
							<option value="min">Minuten</option>
							<option value="s">Sekunden</option>
						</select>
					</label>
				</>
			);
			break;
		default:
			form = idField('Laden erlaubt (boolean, der Knopf schaltet um)', wallbox.enableId, id =>
				patchWallbox({ enableId: id }),
			);
	}

	return (
		<div>
			<div className="ns-toolbar">
				<button
					type="button"
					className="ns-btn"
					onClick={props.onBack}
				>
					← Seiten
				</button>
				<span className="ns-sep" />
				<h2 className="ns-title">Seite: {page.name}</h2>
			</div>
			<div className="ns-editor">
				<div>
					<div
						className="ns-canvas"
						style={{ padding: 24, display: 'flex', justifyContent: 'center' }}
					>
						<BoxesPreview
							page={shown}
							elements={elements}
							selected={selected}
							configured={configured}
							onSelect={setSelected}
						/>
					</div>
					<p className="ns-help">
						Element anklicken = Datenpunkt einstellen · blasse Elemente haben noch keinen Datenpunkt und
						fehlen auf dem Panel · Werte in der Vorschau sind Beispiele
					</p>
				</div>
				<div className="ns-props">
					<h3>{ELEMENT_TITLES[selected]}</h3>
					{form}
					{!configured(selected) && (
						<p className="ns-hint">Noch nicht eingestellt: auf dem Panel fehlt dieses Element.</p>
					)}
				</div>
			</div>
		</div>
	);
}
