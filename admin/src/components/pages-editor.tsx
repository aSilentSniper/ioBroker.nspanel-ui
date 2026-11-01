import React, { useEffect, useState } from 'react';
import { isPin } from '../../../src/lib/pinpage';
import type Connection from '@iobroker/adapter-react/Connection';
import type { RoomConfig } from '../../../src/lib/floorplan';
import {
	iconOf,
	PAGE_ICON_PATHS,
	PAGE_ICONS,
	PAGE_TYPES,
	readSecrets,
	withSecret,
	type PageConfig,
	type PageIcon,
	type PageType,
	type DeparturesConfig,
	type TrashConfig,
	DEMO_ALARM_PAGE,
	DEMO_CHART_PAGE,
	DEMO_CLIMATE_PAGE,
	DEMO_DEPARTURES_PAGE,
	DEMO_DETAILS_PAGE,
	DEMO_ENERGY_PAGE,
	DEMO_MUSIC_PAGE,
	DEMO_SCHEDULE_PAGE,
	DEMO_NETWORK_PAGE,
	DEMO_SERVICE_PAGE,
	DEMO_SCREEN_PAGE,
	DEMO_SHUTTERS_PAGE,
	DEMO_WALLBOX_PAGE,
} from '../../../src/lib/pages';
import { symbolGlyph } from '../../../src/lib/symbols';
import SymbolPicker from './symbol-picker';
import DrawnEditor from './drawn-editor';
import MusicEditor from './music-editor';
import NetworkEditor from './network-editor';
import PowerEditor from './power-editor';
import ScreenEditor from './screen-editor';
import ShutterEditor from './shutter-editor';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import { normalizeTiles, opensOf } from '../../../src/lib/roompage';
import {
	buildTrashPage,
	CARD_RECT,
	LIST_FULL,
	LIST_WITH_CARD,
	ROW_HEIGHT,
	ROW_STEP,
	ROW_TOP,
	type TrashPage,
} from '../../../src/lib/trashpage';
import {
	buildDeparturesPage,
	DEFAULT_ROWS,
	ROW_STEP as DEP_STEP,
	ROW_TOP as DEP_TOP,
	type DeparturesPage,
} from '../../../src/lib/departurepage';
import RoomPageEditor from './roompage-editor';

interface Props {
	pages: PageConfig[];
	/** all rooms (tiles of the floor plan), to show which ones open a page */
	rooms: RoomConfig[];
	onChange: (pages: PageConfig[]) => void;
	onPick: (current: string, apply: (id: string) => void) => void;
	/** page to select when the section opens */
	focusId?: string;
	/** the demo datapoints exist (dev-server): offer the demo pages */
	demo?: boolean;
	socket: Connection;
	/** PIN of the protected pages, the encrypted setting */
	pin?: string;
	onPin?: (pin: string) => void;
	/** passwords of the guest networks, the encrypted setting */
	secrets?: string;
	/** changes pages and passwords together */
	onSecrets?: (pages: PageConfig[], secrets: string) => void;
	/** accent color for the previews */
	accent: string;
}

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)' };

const TYPE_INFO: Record<PageType, { label: string; sub: string; kind: string }> = {
	tiles: { label: 'Kachelseite', sub: '3 × 2 freie Plätze', kind: 'Kachelseite' },
	trash: { label: 'Müllabfuhr', sub: 'Kalender, nächste Termine', kind: 'Listenseite · Müll' },
	departures: {
		label: 'Abfahrten',
		sub: 'Haltestelle, nächste Verbindungen',
		kind: 'Listenseite · Abfahrten',
	},
	energy: { label: 'Energie', sub: 'Netzbezug, Phasen, Heute', kind: 'Energieseite' },
	wallbox: { label: 'Wallbox', sub: 'Laden, Leistung, Start/Stopp', kind: 'Wallboxseite' },
	shutters: { label: 'Rollos', sub: 'alle Rollos, Filter, ▲ ▼', kind: 'Rolloseite' },
	screen: { label: 'Leinwand', sub: 'Hoch, Runter, Kino-Szene', kind: 'Leinwandseite' },
	network: { label: 'Netzwerk', sub: 'Speed, Geräte, Gast-WLAN-QR', kind: 'Netzwerkseite' },
	music: { label: 'Musik', sub: 'Alexa, Spotify oder frei', kind: 'Musikseite' },
	service: { label: 'Service', sub: 'Update, Info, Relais, Neustart, mit PIN', kind: 'Serviceseite' },
	climate: { label: 'Thermostat', sub: 'Heizkreise, Soll, Betriebsart', kind: 'Thermostatseite' },
	alarm: { label: 'Alarm', sub: 'Scharf, unscharf, mit PIN', kind: 'Alarmseite' },
	chart: { label: 'Diagramm', sub: 'Säulen oder Linie aus dem Verlauf', kind: 'Diagrammseite' },
	schedule: { label: 'Zeitplan', sub: 'Schaltzeiten, am Panel änderbar', kind: 'Zeitplanseite' },
};

/** page types of the design that do not exist yet */
const SOON: { label: string; sub: string }[] = [];

const ICON_LABELS: Record<PageIcon, string> = {
	bin: 'Tonne',
	car: 'Auto',
	bolt: 'Blitz',
	wifi: 'WLAN',
	train: 'Zug',
	note: 'Note',
	grid: 'Raster',
};

/**
 * Line drawing of a menu symbol.
 *
 * @param props
 * @param props.icon which symbol
 * @param props.size size in pixels
 */
function Icon(props: { icon: PageIcon; size?: number }): React.JSX.Element {
	const size = props.size ?? 22;
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={2}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<path d={PAGE_ICON_PATHS[props.icon]} />
		</svg>
	);
}

/**
 * Switch with a label.
 *
 * @param props
 * @param props.label text
 * @param props.on state
 * @param props.onChange handler
 * @param props.help optional small text
 */
function Switch(props: {
	label: string;
	on: boolean;
	onChange: (on: boolean) => void;
	help?: string;
}): React.JSX.Element {
	return (
		<div className="ns-switchrow">
			<span>
				{props.label}
				{props.help && <small>{props.help}</small>}
			</span>
			<button
				type="button"
				role="switch"
				aria-checked={props.on}
				aria-label={props.label}
				className={`ns-switch${props.on ? ' on' : ''}`}
				onClick={() => props.onChange(!props.on)}
			>
				<span />
			</button>
		</div>
	);
}

/**
 * Makes an id from a page name that no other page uses.
 *
 * @param name page name
 * @param pages existing pages
 */
function newId(name: string, pages: PageConfig[]): string {
	const base =
		name
			.toLowerCase()
			.replace(/ä/g, 'ae')
			.replace(/ö/g, 'oe')
			.replace(/ü/g, 'ue')
			.replace(/ß/g, 'ss')
			.replace(/[^a-z0-9]+/g, '') || 'seite';
	let id = base;
	for (let n = 2; pages.some(page => page.id === id); n++) {
		id = `${base}${n}`;
	}
	return id;
}

/**
 * RGB565 back to "#rrggbb" (for the preview).
 *
 * @param value 16 bit color
 */
function hex565(value: number): string {
	const r = Math.round(((value >> 11) & 31) * (255 / 31));
	const g = Math.round(((value >> 5) & 63) * (255 / 63));
	const b = Math.round((value & 31) * (255 / 31));
	return `#${[r, g, b].map(n => n.toString(16).padStart(2, '0')).join('')}`;
}

const SAMPLE = (days: number[]): string =>
	JSON.stringify(
		[
			['Gelber Sack', '#ffd60a'],
			['Biotonne', '#8b5e3c'],
			['Papiertonne', '#2f6feb'],
			['Restmüll', '#9aa0aa'],
		].map(([name, color], i) => ({
			name,
			_color: color,
			daysLeft: days[i],
			// Wed 28.10.2026 is "tomorrow" in the sample
			nextDate: new Date(2026, 9, 27 + days[i]).getTime(),
			_completed: false,
		})),
	);

/** Tuesday 27.10.2026, 19:00: tomorrow's bin is due */
const SAMPLE_NOW = new Date(2026, 9, 27, 19, 0);

const dep = (minutes: number): string => new Date(SAMPLE_NOW.getTime() + minutes * 60_000).toISOString();
const DEPARTURE_SAMPLE = JSON.stringify([
	{
		category: 'RE',
		line: 'RE 5',
		destination: 'Hauptbahnhof',
		plannedTime: dep(3),
		actualTime: dep(6),
		platform: '2',
	},
	{ category: 'S', line: 'S 1', destination: 'Flughafen', plannedTime: dep(11), actualTime: dep(11), platform: '4' },
	{ category: 'S', line: 'S 3', destination: 'Nordstadt', plannedTime: dep(18), actualTime: dep(18), platform: '3' },
	{
		category: 'RB',
		line: 'RB 12',
		destination: 'Südring',
		plannedTime: dep(24),
		actualTime: dep(24),
		cancelled: true,
	},
]);

/**
 * The departure board as on the panel (480 x 320) with sample data.
 *
 * @param props
 * @param props.page what the panel shows
 */
function DeparturesPreview(props: { page: DeparturesPage }): React.JSX.Element {
	const { page } = props;
	return (
		<svg
			viewBox="0 0 480 320"
			width={480}
			height={320}
			role="img"
			aria-label="Vorschau der Abfahrten"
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
				d="M42 24l-8 8 8 8"
				stroke={C.muted}
				strokeWidth={2.4}
				fill="none"
				strokeLinecap="round"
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
				<g>
					<rect
						x={338}
						y={16}
						width={126}
						height={30}
						rx={10}
						fill={C.tile}
					/>
					<text
						x={401}
						y={37}
						fontSize={14}
						fontWeight={700}
						fill={C.text}
						textAnchor="middle"
					>
						{page.chip}
					</text>
				</g>
			)}
			{page.rows.map((row, i) => {
				const y = DEP_TOP + i * DEP_STEP;
				return (
					<g key={row.line}>
						<rect
							x={20}
							y={y}
							width={440}
							height={54}
							rx={14}
							fill={C.tile}
						/>
						<rect
							x={30}
							y={y + 11}
							width={60}
							height={32}
							rx={8}
							fill={hex565(row.color)}
						/>
						<text
							x={60}
							y={y + 33}
							fontSize={18}
							fontWeight={800}
							fill="#ffffff"
							textAnchor="middle"
						>
							{row.line}
						</text>
						<text
							x={102}
							y={y + 22}
							fontSize={16}
							fontWeight={700}
							fill={row.cancelled ? C.muted : C.text}
							textDecoration={row.cancelled ? 'line-through' : undefined}
						>
							{row.direction}
						</text>
						<text
							x={102}
							y={y + 43}
							fontSize={12}
							fontWeight={700}
							fill={row.cancelled ? C.accent : C.muted}
						>
							{row.sub}
						</text>
						{row.delay > 0 && (
							<text
								x={356}
								y={y + 34}
								fontSize={18}
								fontWeight={800}
								fill={C.accent}
								textAnchor="end"
							>
								+{row.delay}
							</text>
						)}
						<text
							x={450}
							y={y + 38}
							fontSize={30}
							fontWeight={800}
							fill={row.cancelled ? C.muted : C.text}
							textAnchor="end"
						>
							{row.when}
						</text>
					</g>
				);
			})}
		</svg>
	);
}

/**
 * The garbage page as on the panel (480 x 320) with sample data.
 *
 * @param props
 * @param props.page what the panel shows
 */
function TrashPreview(props: { page: TrashPage }): React.JSX.Element {
	const { page } = props;
	const card = page.card;
	const [lx, lw] = card ? LIST_WITH_CARD : LIST_FULL;
	const titleLines = card
		? card.title.split(' ').reduce<string[]>((lines, word) => {
				const last = lines[lines.length - 1];
				if (last !== undefined && `${last} ${word}`.length <= 9) {
					lines[lines.length - 1] = `${last} ${word}`;
				} else {
					lines.push(word);
				}
				return lines;
			}, [])
		: [];
	return (
		<svg
			viewBox="0 0 480 320"
			width={480}
			height={320}
			role="img"
			aria-label="Vorschau der Müllseite"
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
				d="M42 24l-8 8 8 8"
				stroke={C.muted}
				strokeWidth={2.4}
				fill="none"
				strokeLinecap="round"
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
			<rect
				x={338}
				y={16}
				width={126}
				height={30}
				rx={10}
				fill={C.tile}
			/>
			<text
				x={401}
				y={37}
				fontSize={14}
				fontWeight={700}
				fill={C.text}
				textAnchor="middle"
			>
				{page.date}
			</text>
			{card && (
				<g>
					<rect
						x={CARD_RECT[0]}
						y={CARD_RECT[1]}
						width={CARD_RECT[2]}
						height={CARD_RECT[3]}
						rx={16}
						fill={hex565(card.color)}
					/>
					<text
						x={28}
						y={94}
						fontSize={17}
						fontWeight={800}
						fill="#111111"
						letterSpacing={1.5}
					>
						{card.top}
					</text>
					{titleLines.map((line, i) => (
						<text
							key={line}
							x={28}
							y={134 + i * 34}
							fontSize={32}
							fontWeight={800}
							fill="#111111"
						>
							{line}
						</text>
					))}
					<text
						x={28}
						y={204}
						fontSize={13}
						fontWeight={700}
						fill="#111111"
					>
						{card.sub.split(' · ')[0]}
					</text>
					<text
						x={28}
						y={222}
						fontSize={13}
						fontWeight={700}
						fill="#111111"
					>
						{card.sub.split(' · ')[1] ?? ''}
					</text>
					{card.button && (
						<g>
							<rect
								x={28}
								y={248}
								width={172}
								height={44}
								rx={12}
								fill="#111111"
							/>
							<text
								x={114}
								y={276}
								fontSize={14}
								fontWeight={700}
								fill={C.text}
								textAnchor="middle"
							>
								{card.button}
							</text>
						</g>
					)}
				</g>
			)}
			{page.rows.map((row, i) => {
				const y = ROW_TOP + i * ROW_STEP;
				return (
					<g key={row.name}>
						<rect
							x={lx}
							y={y}
							width={lw}
							height={ROW_HEIGHT}
							rx={14}
							fill={C.tile}
						/>
						<rect
							x={lx}
							y={y + 14}
							width={8}
							height={ROW_HEIGHT - 28}
							fill={hex565(row.color)}
						/>
						<text
							x={lx + 20}
							y={y + 22}
							fontSize={16}
							fontWeight={700}
							fill={C.text}
						>
							{row.name}
						</text>
						<text
							x={lx + 20}
							y={y + 43}
							fontSize={12}
							fontWeight={700}
							fill={C.muted}
						>
							{row.date}
						</text>
						<text
							x={lx + lw - 12}
							y={y + (card ? 34 : 38)}
							fontSize={card ? 16 : 30}
							fontWeight={800}
							fill={C.text}
							textAnchor="end"
						>
							{row.when}
						</text>
					</g>
				);
			})}
			{page.rows.length === 0 && !card && (
				<text
					x={240}
					y={172}
					fontSize={22}
					fontWeight={700}
					fill={C.muted}
					textAnchor="middle"
				>
					Keine Termine gefunden
				</text>
			)}
		</svg>
	);
}

/**
 * The pages of the panel: list, properties, type picker and the editors of the pages.
 *
 * @param props pages, rooms, change handler and the datapoint picker
 */
export default function PagesEditor(props: Props): React.JSX.Element {
	const { pages, rooms, onChange, onPick } = props;
	const [selected, setSelected] = useState(
		Math.max(
			0,
			pages.findIndex(page => page.id === props.focusId),
		),
	);
	const [designing, setDesigning] = useState(false);
	const [picking, setPicking] = useState(false);
	const [tomorrow, setTomorrow] = useState(true);
	const index = Math.min(selected, pages.length - 1);
	const page: PageConfig | undefined = pages[index];

	useEffect(() => {
		const at = pages.findIndex(entry => entry.id === props.focusId);
		if (at >= 0) {
			setSelected(at);
			setDesigning(false);
		}
	}, [props.focusId]);

	const patch = (changes: Partial<PageConfig>): void =>
		onChange(pages.map((entry, i) => (i === index ? { ...entry, ...changes } : entry)));
	const patchTrash = (changes: Partial<TrashConfig>): void => patch({ trash: { ...page?.trash, ...changes } });
	const move = (at: number, by: number): void => {
		const target = at + by;
		if (target < 0 || target >= pages.length) {
			return;
		}
		const next = [...pages];
		[next[at], next[target]] = [next[target], next[at]];
		onChange(next);
		setSelected(target);
	};
	const add = (type: PageType): void => {
		const name = TYPE_INFO[type].label.toUpperCase();
		const entry: PageConfig = { id: newId(name, pages), name, type };
		if (type === 'trash') {
			entry.trash = { banner: true };
		}
		onChange([...pages, entry]);
		setSelected(pages.length);
		setPicking(false);
	};
	const addDemo = (demo: PageConfig): void => {
		const entry: PageConfig = { ...demo, id: newId(demo.name, pages) };
		onChange([...pages, entry]);
		setSelected(pages.length);
		setPicking(false);
	};
	const remove = (): void => {
		const rest = pages.filter((_, i) => i !== index);
		if (page?.type === 'network' && props.onSecrets) {
			props.onSecrets(rest, withSecret(props.secrets, page.id, ''));
		} else {
			onChange(rest);
		}
		setSelected(Math.max(0, index - 1));
		setDesigning(false);
	};
	const status = (entry: PageConfig): string =>
		entry.type === 'trash'
			? `trashschedule.${entry.trash?.instance ?? 0}`
			: entry.type === 'departures'
				? (entry.departures?.source ?? 'dbtimetables')
				: entry.type === 'energy' || entry.type === 'wallbox'
					? TYPE_INFO[entry.type].label
					: entry.type === 'service'
						? 'mit PIN'
						: entry.type === 'music'
							? `${(entry.music?.players ?? []).length} Player`
							: entry.type === 'network'
								? entry.network?.ssid || 'Netzwerk'
								: entry.type === 'screen'
									? entry.screen?.room || 'Leinwand'
									: entry.type === 'shutters'
										? `${(entry.shutters?.items ?? []).length} Rollos`
										: entry.type === 'climate'
											? `${(entry.climate?.zones ?? []).length} Heizkreise`
											: entry.type === 'schedule'
												? `${(entry.schedule?.items ?? []).length} Zeiten`
												: entry.type === 'alarm' || entry.type === 'chart'
													? TYPE_INFO[entry.type].label
													: `${(entry.tiles ?? []).length} von 6 Kacheln`;

	if (
		designing &&
		page &&
		(page.type === 'climate' || page.type === 'alarm' || page.type === 'chart' || page.type === 'schedule')
	) {
		return (
			<DrawnEditor
				page={page}
				accent={props.accent}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
			/>
		);
	}

	if (designing && page && (page.type === 'energy' || page.type === 'wallbox')) {
		return (
			<PowerEditor
				page={page}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
			/>
		);
	}

	if (designing && page?.type === 'music') {
		return (
			<MusicEditor
				page={page}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
				socket={props.socket}
			/>
		);
	}

	if (designing && page?.type === 'network') {
		return (
			<NetworkEditor
				page={page}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
				password={readSecrets(props.secrets)[page.id] ?? page.network?.password ?? ''}
				onPassword={password =>
					props.onSecrets?.(
						pages.map((entry, i) =>
							i === index ? { ...entry, network: { ...entry.network, password: undefined } } : entry,
						),
						withSecret(props.secrets, page.id, password),
					)
				}
			/>
		);
	}

	if (designing && page?.type === 'screen') {
		return (
			<ScreenEditor
				page={page}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
			/>
		);
	}

	if (designing && page?.type === 'shutters') {
		return (
			<ShutterEditor
				page={page}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
			/>
		);
	}

	if (designing && page?.type === 'tiles') {
		return (
			<RoomPageEditor
				heading={`Seite: ${page.name}`}
				title={page.name}
				chipText=""
				tiles={normalizeTiles(page.tiles ?? [])}
				linkPages={pages}
				onTiles={next => patch({ tiles: next })}
				onPick={onPick}
				backLabel="← Seiten"
				onBack={() => setDesigning(false)}
			/>
		);
	}

	if (designing && page?.type === 'trash') {
		const config = page.trash;
		// "nothing tomorrow": the next bin is 3 days away
		const shown = buildTrashPage(config, SAMPLE(tomorrow ? [1, 2, 6, 8] : [3, 4, 6, 8]), SAMPLE_NOW);
		return (
			<div>
				<div className="ns-toolbar">
					<button
						type="button"
						className="ns-btn"
						onClick={() => setDesigning(false)}
					>
						← Seiten
					</button>
					<span className="ns-sep" />
					<strong>Seite: {page.name}</strong>
					<span style={{ flexGrow: 1 }} />
					<button
						type="button"
						className={`ns-btn${tomorrow ? ' on' : ''}`}
						onClick={() => setTomorrow(true)}
					>
						Vorschau: morgen Abholung
					</button>
					<button
						type="button"
						className={`ns-btn${tomorrow ? '' : ' on'}`}
						onClick={() => setTomorrow(false)}
					>
						Vorschau: nichts morgen
					</button>
				</div>
				<div className="ns-editor">
					<div>
						<div
							className="ns-canvas"
							style={{ padding: 24, display: 'flex', justifyContent: 'center' }}
						>
							<TrashPreview page={shown} />
						</div>
						<p className="ns-hint">
							Vorschau in Originalgröße (480 × 320) mit Beispieldaten. Die große Karte erscheint, sobald
							eine Abholung ansteht; sonst zeigt die Seite nur die Liste.
						</p>
					</div>
					<div className="ns-props">
						<h4>Datenquelle</h4>
						<label className="ns-field">
							Adapter
							<input
								value="trashschedule"
								readOnly
							/>
							<small>Die Termine kommen aus dem Adapter trashschedule (Kalender per iCal-Adapter).</small>
						</label>
						<label className="ns-field">
							Instanz
							<input
								type="number"
								min={0}
								value={config?.instance ?? 0}
								onChange={e => patchTrash({ instance: Math.max(0, Number(e.target.value) || 0) })}
							/>
						</label>
						<label className="ns-field">
							Tonnen (leer = alle)
							<input
								value={(config?.types ?? []).join(', ')}
								placeholder="Biotonne, Papiertonne"
								onChange={e =>
									patchTrash({
										types: e.target.value
											.split(',')
											.map(name => name.trim())
											.filter(name => name !== ''),
									})
								}
							/>
							<small>Namen so, wie sie in trashschedule heißen. Die Farben kommen von dort.</small>
						</label>
						<h4>Anzeige</h4>
						<label className="ns-field">
							Zeilen in der Liste
							<select
								value={Math.min(4, Math.max(3, config?.rows ?? 4))}
								onChange={e => patchTrash({ rows: Number(e.target.value) })}
							>
								<option value={4}>4</option>
								<option value={3}>3</option>
							</select>
						</label>
						<Switch
							label="Große Karte bei Abholung heute oder morgen"
							on={config?.banner !== false}
							onChange={on => patchTrash({ banner: on })}
						/>
						<Switch
							label="Knopf „Rausgestellt“"
							help="Merkt sich, bis die Tonne geleert ist."
							on={config?.button !== false}
							onChange={on => patchTrash({ button: on })}
						/>
						<label className="ns-field">
							Erinnerung ab (Uhr am Vortag)
							<input
								value={config?.remindFrom ?? '18:00'}
								placeholder="18:00"
								onChange={e => patchTrash({ remindFrom: e.target.value })}
							/>
						</label>
						<label className="ns-field">
							„bis … raus“ in der Karte
							<input
								value={config?.outBy ?? '06:00'}
								placeholder="06:00"
								onChange={e => patchTrash({ outBy: e.target.value })}
							/>
						</label>
					</div>
				</div>
			</div>
		);
	}

	if (designing && page?.type === 'departures') {
		const config = page.departures;
		const shown = buildDeparturesPage(config, DEPARTURE_SAMPLE, SAMPLE_NOW);
		const patchDep = (changes: Partial<DeparturesConfig>): void => patch({ departures: { ...config, ...changes } });
		const source = config?.source ?? 'dbtimetables';
		return (
			<div>
				<div className="ns-toolbar">
					<button
						type="button"
						className="ns-btn"
						onClick={() => setDesigning(false)}
					>
						← Seiten
					</button>
					<span className="ns-sep" />
					<strong>Seite: {page.name}</strong>
				</div>
				<div className="ns-editor">
					<div>
						<div
							className="ns-canvas"
							style={{ padding: 24, display: 'flex', justifyContent: 'center' }}
						>
							<DeparturesPreview page={shown} />
						</div>
						<p className="ns-hint">
							Vorschau in Originalgröße (480 × 320) mit Beispieldaten. Das rote „+3“ ist die Verspätung in
							Minuten, eine ausfallende Fahrt steht grau mit „Fällt aus“.
						</p>
					</div>
					<div className="ns-props">
						<h4>Datenquelle</h4>
						<label className="ns-field">
							Adapter
							<select
								value={source}
								onChange={e => patchDep({ source: e.target.value as DeparturesConfig['source'] })}
							>
								<option value="dbtimetables">dbtimetables (Deutsche Bahn)</option>
								<option value="public-transport">public-transport (HAFAS, EFA, MOTIS …)</option>
							</select>
						</label>
						<label className="ns-field">
							Instanz
							<input
								type="number"
								min={0}
								value={config?.instance ?? 0}
								onChange={e => patchDep({ instance: Math.max(0, Number(e.target.value) || 0) })}
							/>
						</label>
						<label className="ns-field">
							{source === 'dbtimetables' ? 'Nummer der Abfahrtstafel' : 'ID der Haltestelle'}
							<input
								value={config?.station ?? ''}
								placeholder={source === 'dbtimetables' ? '0' : '900350163'}
								onChange={e => patchDep({ station: e.target.value.trim() })}
							/>
							<small>
								{source === 'dbtimetables'
									? 'Aus dem Objektbaum: dbtimetables.0.DepartureTimetable0 → die Zahl am Ende.'
									: 'Aus dem Objektbaum: public-transport.0.Stations.<ID>.json.'}
							</small>
						</label>
						<h4>Anzeige</h4>
						<label className="ns-field">
							Name der Haltestelle (Kopfzeile)
							<input
								value={config?.label ?? ''}
								maxLength={9}
								placeholder="Hbf"
								onChange={e => patchDep({ label: e.target.value })}
							/>
							<small>Erscheint als „ab Hbf“. Bis 9 Zeichen.</small>
						</label>
						<label className="ns-field">
							Zeilen
							<select
								value={Math.min(4, Math.max(3, config?.rows ?? DEFAULT_ROWS))}
								onChange={e => patchDep({ rows: Number(e.target.value) })}
							>
								<option value={4}>4</option>
								<option value={3}>3</option>
							</select>
						</label>
						<p className="ns-hint">
							Gelesen wird der JSON-Datenpunkt der Haltestelle. Bei public-transport muss er „Raw data of
							all departures“ liefern.
						</p>
					</div>
				</div>
			</div>
		);
	}

	const openedBy = page
		? rooms
				.filter(room => opensOf(room) === `page:${page.id}`)
				.map(room => `Kachel „${room.name}“${room.floor ? ` (${room.floor})` : ''}`)
		: [];

	return (
		<div className="ns-card">
			<div className="ns-toolbar">
				<h2 style={{ margin: 0 }}>Seiten</h2>
				<span style={{ flexGrow: 1 }} />
				<button
					type="button"
					className="ns-btn primary"
					onClick={() => setPicking(!picking)}
				>
					＋ Seite hinzufügen
				</button>
				{props.demo && (
					<button
						type="button"
						className="ns-btn"
						title="Dev-Server: Seite mit Demo-Datenpunkten"
						onClick={() => addDemo(DEMO_DEPARTURES_PAGE)}
					>
						＋ Demo: Abfahrten
					</button>
				)}
				{props.demo && (
					<button
						type="button"
						className="ns-btn"
						title="Dev-Server: Seite mit Demo-Datenpunkten"
						onClick={() => addDemo(DEMO_ENERGY_PAGE)}
					>
						＋ Demo: Energie
					</button>
				)}
				{props.demo && (
					<button
						type="button"
						className="ns-btn"
						title="Dev-Server: Seite mit Demo-Datenpunkten"
						onClick={() => addDemo(DEMO_WALLBOX_PAGE)}
					>
						＋ Demo: Wallbox
					</button>
				)}
				{props.demo && (
					<button
						type="button"
						className="ns-btn"
						title="Dev-Server: Seite mit Demo-Datenpunkten"
						onClick={() => addDemo(DEMO_SHUTTERS_PAGE)}
					>
						＋ Demo: Rollos
					</button>
				)}
				{props.demo && (
					<button
						type="button"
						className="ns-btn"
						title="Dev-Server: Seite mit Demo-Datenpunkten"
						onClick={() => addDemo(DEMO_SCREEN_PAGE)}
					>
						＋ Demo: Leinwand
					</button>
				)}
				{props.demo && (
					<button
						type="button"
						className="ns-btn"
						title="Dev-Server: Seite mit Demo-Datenpunkten"
						onClick={() => addDemo(DEMO_NETWORK_PAGE)}
					>
						＋ Demo: Netzwerk
					</button>
				)}
				{props.demo && (
					<button
						type="button"
						className="ns-btn"
						title="Dev-Server: Seite mit Demo-Datenpunkten"
						onClick={() => addDemo(DEMO_MUSIC_PAGE)}
					>
						＋ Demo: Musik
					</button>
				)}
				{props.demo &&
					[
						{ label: 'Thermostat', page: DEMO_CLIMATE_PAGE },
						{ label: 'Alarm', page: DEMO_ALARM_PAGE },
						{ label: 'Diagramm', page: DEMO_CHART_PAGE },
						{ label: 'Zeitplan', page: DEMO_SCHEDULE_PAGE },
						{ label: 'Details', page: DEMO_DETAILS_PAGE },
					].map(entry => (
						<button
							key={entry.label}
							type="button"
							className="ns-btn"
							title="Dev-Server: Seite mit Demo-Datenpunkten"
							onClick={() => addDemo(entry.page)}
						>
							＋ Demo: {entry.label}
						</button>
					))}
				{props.demo && (
					<button
						type="button"
						className="ns-btn"
						title="Dev-Server: Service-Seite"
						onClick={() => addDemo(DEMO_SERVICE_PAGE)}
					>
						＋ Demo: Service
					</button>
				)}
			</div>
			<p className="ns-hint">
				Seiten sind alles außer den Räumen: Müll, Wallbox, Energie und so weiter. Sie erscheinen im Seitenmenü
				des Panels und lassen sich von jeder Grundriss-Kachel aus öffnen.
			</p>
			<div className="ns-editor">
				<div>
					{pages.length === 0 && <p className="ns-hint">Noch keine Seite.</p>}
					{pages.map((entry, i) => (
						<div
							key={entry.id}
							role="button"
							tabIndex={0}
							className={`ns-pagerow${i === index ? ' active' : ''}`}
							onClick={() => setSelected(i)}
							onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && setSelected(i)}
						>
							<span className="ns-pageicon">
								{entry.symbol ? (
									<span className="ns-mdi">{symbolGlyph(entry.symbol)}</span>
								) : (
									<Icon icon={iconOf(entry)} />
								)}
							</span>
							<span className="ns-pagename">
								<strong>{entry.name}</strong>
								<small>{TYPE_INFO[entry.type].kind}</small>
							</span>
							<span className="ns-pagestatus">{status(entry)}</span>
							<span className={`ns-badge${entry.menu === false ? '' : ' on'}`}>
								{entry.menu === false ? 'nicht im Menü' : 'im Menü'}
							</span>
							<button
								type="button"
								className="ns-btn icon"
								aria-label="Nach oben"
								disabled={i === 0}
								onClick={e => {
									e.stopPropagation();
									move(i, -1);
								}}
							>
								↑
							</button>
						</div>
					))}
					{picking && (
						<div
							className="ns-card"
							style={{ marginTop: 12 }}
						>
							<h4>Neue Seite: Art wählen</h4>
							<div className="ns-types">
								{PAGE_TYPES.map(type => (
									<button
										key={type}
										type="button"
										className="ns-type"
										onClick={() => add(type)}
									>
										<strong>{TYPE_INFO[type].label}</strong>
										<small>{TYPE_INFO[type].sub}</small>
									</button>
								))}
								{SOON.map(entry => (
									<button
										key={entry.label}
										type="button"
										className="ns-type"
										disabled
									>
										<strong>{entry.label}</strong>
										<small>{entry.sub} · kommt noch</small>
									</button>
								))}
							</div>
						</div>
					)}
				</div>

				<div className="ns-props">
					{page ? (
						<>
							<h4>Seite: {page.name}</h4>
							<label className="ns-field">
								Name (Titel auf dem Panel)
								<input
									value={page.name}
									maxLength={12}
									onChange={e => patch({ name: e.target.value })}
								/>
							</label>
							<label className="ns-field">
								Art
								<select
									value={page.type}
									disabled
								>
									<option value={page.type}>{TYPE_INFO[page.type].kind}</option>
								</select>
							</label>
							<label className="ns-field">
								Symbol im Menü
								<select
									value={iconOf(page)}
									onChange={e => patch({ icon: e.target.value as PageIcon })}
								>
									{PAGE_ICONS.map(icon => (
										<option
											key={icon}
											value={icon}
										>
											{ICON_LABELS[icon]}
										</option>
									))}
								</select>
							</label>
							<SymbolPicker
								label="Eigenes Symbol (optional)"
								value={page.symbol}
								none="wie oben"
								onChange={name => patch({ symbol: name })}
							/>
							<Switch
								label="Im Seitenmenü zeigen"
								on={page.menu !== false}
								onChange={on => patch({ menu: on ? undefined : false })}
							/>
							{page.type === 'service' ? (
								<>
									<Switch
										label="Mit langem Druck öffnen (Titel im Grundriss, 1 Sekunde)"
										on={page.longPress === true}
										onChange={on => patch({ longPress: on ? true : undefined })}
									/>
									<label className="ns-field">
										PIN (4 Ziffern)
										<input
											type="password"
											inputMode="numeric"
											maxLength={4}
											value={props.pin ?? ''}
											onChange={e => props.onPin?.(e.target.value.replace(/\D/g, ''))}
										/>
										<small>Gilt für alle geschützten Seiten, wird verschlüsselt gespeichert.</small>
										{!isPin(props.pin) && (
											<small className="ns-warn">
												⚠ Ohne PIN öffnet sich die Service-Seite für jeden.
											</small>
										)}
									</label>
								</>
							) : (
								<Switch
									label="PIN verlangen"
									on={page.pin === true}
									onChange={on => patch({ pin: on ? true : undefined })}
								/>
							)}
							{page.pin === true && !isPin(props.pin) && (
								<p className="ns-warn">⚠ Noch keine PIN gesetzt, das geht auf der Service-Seite.</p>
							)}
							{page.type === 'trash' && (
								<Switch
									label="Bei Ereignis automatisch öffnen (z. B. Müll morgen)"
									on={page.autoOpen === true}
									onChange={on => patch({ autoOpen: on ? true : undefined })}
								/>
							)}
							<div className="ns-field">
								Geöffnet von
								{page.menu !== false && <span>Seitenmenü</span>}
								{openedBy.map(text => (
									<span key={text}>{text}</span>
								))}
								<small>Im Grundriss: Kachel wählen, „Beim Antippen“ → Seite.</small>
							</div>
							{page.type !== 'service' && (
								<button
									type="button"
									className="ns-btn primary"
									onClick={() => setDesigning(true)}
								>
									Seite gestalten →
								</button>
							)}
							<div className="ns-chips">
								<button
									type="button"
									className="ns-btn danger"
									onClick={remove}
								>
									Seite löschen
								</button>
							</div>
						</>
					) : (
						<p className="ns-hint">Seite links wählen oder neu anlegen.</p>
					)}
				</div>
			</div>
		</div>
	);
}
