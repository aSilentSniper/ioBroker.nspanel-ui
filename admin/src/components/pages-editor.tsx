import React, { useEffect, useRef, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import { MAX_ROOM_TILES, type RoomConfig } from '../../../src/lib/floorplan';
import {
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
	DEMO_BYD_PAGE,
	DEMO_CAR_PAGE,
	DEMO_CHART_PAGE,
	DEMO_CLIMATE_PAGE,
	DEMO_DEPARTURES_PAGE,
	DEMO_DETAILS_PAGE,
	DEMO_ENERGY_PAGE,
	DEMO_SOLAR_PAGE,
	DEMO_MUSIC_PAGE,
	DEMO_ROBOT_PAGE,
	DEMO_VALETUDO_PAGE,
	DEMO_SCHEDULE_PAGE,
	DEMO_NETWORK_PAGE,
	DEMO_SERVICE_PAGE,
	DEMO_SCREEN_PAGE,
	DEMO_SHUTTERS_PAGE,
	DEMO_WALLBOX_PAGE,
} from '../../../src/lib/pages';
import { pageNeedsPin } from '../../../src/lib/pinpage';
import { ALIGN, FONT, rgb565ToHex } from '../../../src/lib/draw';
import { symbolGlyph } from '../../../src/lib/symbols';
import SymbolPicker from './symbol-picker';
import { useConfirm } from './confirm';
import DrawnEditor from './drawn-editor';
import MusicEditor from './music-editor';
import NetworkEditor from './network-editor';
import WallboxEditor from './wallbox-editor';
import EnergyEditor from './energy-editor';
import CarEditor from './car-editor';
import RobotEditor from './robot-editor';
import ScreenEditor from './screen-editor';
import ShutterEditor from './shutter-editor';
import { DEFAULT_THEME, INK_ON_COLOR } from '../../../src/lib/protocol';
import { normalizeTiles, opensOf } from '../../../src/lib/roompage';
import {
	buildTrashPage,
	CARD_RECT,
	LIST_FULL,
	LIST_WITH_CARD,
	rowName,
	trashJsonId,
	ROW_HEIGHT,
	ROW_STEP,
	ROW_TOP,
	type TrashPage,
} from '../../../src/lib/trashpage';
import {
	buildDeparturesPage,
	DEFAULT_ROWS,
	departuresId,
	destinationWidth,
	ROW_STEP as DEP_STEP,
	ROW_TOP as DEP_TOP,
	type DeparturesPage,
} from '../../../src/lib/departurepage';
import RoomPageEditor from './roompage-editor';
import { TYPE_INFO } from './page-types';
import EditorHeader from './editor-header';
import NumberField from './number-field';
import PreviewFrame from './preview-frame';
import Switch from './switch';
import TextField from './text-field';
import Empty from './empty';
import PanelHeader from './panel-header';
import PanelText from './panel-text';
import { ICON_SYMBOLS, pageSymbol } from '../../../src/lib/pagestatus';
import { useLive, useNow } from './live';
import { t } from '../../../src/lib/i18n';

interface Props {
	pages: PageConfig[];
	/** all rooms (tiles of the floor plan), to show which ones open a page */
	rooms: RoomConfig[];
	onChange: (pages: PageConfig[]) => void;
	onPick: (current: string, apply: (id: string) => void) => void;
	/** page to select when the section opens */
	focusId?: string;
	/** time of the jump, so the same page can be opened twice */
	focusAt?: number;
	/** the jump goes right into the editor of the page */
	focusDesign?: boolean;
	/** set when a tile of the floor plan opened the page: goes back there */
	onBackToTile?: () => void;
	/** the demo datapoints exist (dev-server): offer the demo pages */
	demo?: boolean;
	socket: Connection;
	/** a PIN is set, without one protected pages stay locked */
	hasPin: boolean;
	/** passwords of the guest networks, the encrypted setting */
	secrets?: string;
	/** changes pages and passwords together */
	onSecrets?: (pages: PageConfig[], secrets: string) => void;
	/** accent color for the previews */
	accent: string;
}

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)' };

const ICON_LABELS: Record<PageIcon, string> = {
	get bin(): string {
		return t('Tonne');
	},
	get car(): string {
		return t('Auto');
	},
	get bolt(): string {
		return t('Blitz');
	},
	wifi: 'WLAN',
	get train(): string {
		return t('Zug');
	},
	get note(): string {
		return t('Note');
	},
	get grid(): string {
		return t('Raster');
	},
};

/**
 * Makes an id from a page name that no other page uses.
 *
 * @param name page name
 * @param pages existing pages
 */
export function newId(name: string, pages: PageConfig[]): string {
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

const SAMPLE_DAYS = [1, 2, 6, 8];
/** garbage collections of the example */
const sample = (): string =>
	JSON.stringify(
		[
			[t('Gelber Sack'), '#ffd60a'],
			[t('Biotonne'), '#8b5e3c'],
			[t('Papiertonne'), '#2f6feb'],
			[t('Restmüll'), '#9aa0aa'],
		].map(([name, color], i) => ({
			name,
			_color: color,
			daysLeft: SAMPLE_DAYS[i],
			// Wed 28.10.2026 is "tomorrow" in the sample
			nextDate: new Date(2026, 9, 27 + SAMPLE_DAYS[i]).getTime(),
			_completed: false,
		})),
	);

/** Tuesday 27.10.2026, 19:00: tomorrow's bin is due */
const SAMPLE_NOW = new Date(2026, 9, 27, 19, 0);

/**
 * The departure board as on the panel (480 x 320) .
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
			aria-label={t('Vorschau der Abfahrten')}
			style={{ background: C.bg, display: 'block', fontFamily: 'Manrope, sans-serif', userSelect: 'none' }}
		>
			<PanelHeader
				title={page.title}
				chip={page.chip}
			/>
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
							fill={rgb565ToHex(row.color)}
						/>
						<PanelText
							x={30}
							y={y + 11}
							w={60}
							h={32}
							font={FONT.num24}
							fill={'#ffffff'}
							align={ALIGN.center}
						>
							{row.line}
						</PanelText>
						<PanelText
							x={102}
							y={y + 5}
							w={206}
							h={24}
							font={FONT.text}
							fill={row.cancelled ? C.muted : C.text}
						>
							{row.direction}
						</PanelText>
						{row.cancelled && (
							<rect
								x={102}
								y={y + 17}
								width={destinationWidth(row.direction)}
								height={2}
								fill={C.muted}
							/>
						)}
						<PanelText
							x={102}
							y={y + 30}
							w={206}
							h={20}
							font={FONT.small}
							fill={row.cancelled ? C.accent : C.muted}
						>
							{row.sub}
						</PanelText>
						{row.delay > 0 && (
							<PanelText
								x={310}
								y={y + 15}
								w={44}
								h={24}
								font={FONT.num24}
								fill={C.accent}
								align={ALIGN.right}
							>{`+${row.delay}`}</PanelText>
						)}
						<PanelText
							x={356}
							y={y + 7}
							w={94}
							h={40}
							font={FONT.num32}
							fill={row.cancelled ? C.muted : C.text}
							align={ALIGN.right}
						>
							{row.when}
						</PanelText>
					</g>
				);
			})}
		</svg>
	);
}

/**
 * The garbage page as on the panel (480 x 320). Positions as in the HMI (ls~c, ls~r),
 * moved 10 px to the right into design coordinates.
 *
 * @param props
 * @param props.page what the panel shows
 */
function TrashPreview(props: { page: TrashPage }): React.JSX.Element {
	const { page } = props;
	const card = page.card;
	const [lx, lw] = card ? LIST_WITH_CARD : LIST_FULL;
	return (
		<svg
			viewBox="0 0 480 320"
			width={480}
			height={320}
			role="img"
			aria-label={t('Vorschau der Müllseite')}
			style={{ background: C.bg, display: 'block', userSelect: 'none' }}
		>
			<PanelHeader
				title={page.title}
				chip={page.date}
			/>
			{card && (
				<g fill={INK_ON_COLOR}>
					<rect
						x={CARD_RECT[0]}
						y={CARD_RECT[1]}
						width={CARD_RECT[2]}
						height={CARD_RECT[3]}
						rx={16}
						fill={rgb565ToHex(card.color)}
					/>
					<PanelText
						x={32}
						y={74}
						w={168}
						h={28}
						font={FONT.num24}
						fill={INK_ON_COLOR}
					>
						{card.top}
					</PanelText>
					{/* Barlow 48 for short words, else Barlow 32 */}
					<PanelText
						x={32}
						y={104}
						w={168}
						h={96}
						font={card.big ? FONT.num48 : FONT.num32}
						lines={card.big ? 2 : 4}
						fill={INK_ON_COLOR}
					>
						{card.title}
					</PanelText>
					<PanelText
						x={32}
						y={204}
						w={168}
						h={36}
						font={FONT.small}
						lines={2}
						fill={INK_ON_COLOR}
					>
						{card.sub}
					</PanelText>
					{card.button && (
						<g>
							<rect
								x={32}
								y={248}
								width={168}
								height={44}
								rx={11}
							/>
							<PanelText
								x={32}
								y={248}
								w={168}
								h={44}
								font={FONT.text}
								fill={C.text}
								align={ALIGN.center}
							>
								{card.button}
							</PanelText>
						</g>
					)}
				</g>
			)}
			{page.rows.map((row, i) => {
				const y = ROW_TOP + i * ROW_STEP;
				// same width, font and shortening as on the panel
				const name = rowName(row.name, row.completed ? t('erledigt') : row.when, lw);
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
							fill={rgb565ToHex(row.color)}
						/>
						<PanelText
							x={lx + 20}
							y={y + 5}
							w={name.width}
							h={24}
							font={name.font}
							fill={C.text}
						>
							{name.text}
						</PanelText>
						<PanelText
							x={lx + 20}
							y={y + 30}
							w={128}
							h={20}
							font={FONT.small}
							fill={C.muted}
						>
							{row.date}
						</PanelText>
						<PanelText
							x={lx + lw - 118}
							y={y + 7}
							w={108}
							h={40}
							font={FONT.num32}
							fill={C.text}
							align={ALIGN.right}
						>
							{row.when}
						</PanelText>
					</g>
				);
			})}
			{page.rows.length === 0 && !card && (
				<PanelText
					x={20}
					y={150}
					w={440}
					h={36}
					font={FONT.num32}
					fill={C.muted}
					align={ALIGN.center}
				>
					{t('Keine Termine gefunden')}
				</PanelText>
			)}
		</svg>
	);
}

/** smooth scrolling, unless the system asks for reduced motion */
function scrollBehavior(): ScrollBehavior {
	return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

/** pages with demo datapoints the dev-server offers (only there) */
function demoPages(): { key: string; label: string; page: PageConfig }[] {
	return [
		{ key: 'departures', label: t('Abfahrten'), page: DEMO_DEPARTURES_PAGE },
		{ key: 'energy', label: t('Energie'), page: DEMO_ENERGY_PAGE },
		{ key: 'solar', label: t('Energie mit PV'), page: DEMO_SOLAR_PAGE },
		{ key: 'wallbox', label: t('Wallbox'), page: DEMO_WALLBOX_PAGE },
		{ key: 'shutters', label: t('Rollos'), page: DEMO_SHUTTERS_PAGE },
		{ key: 'screen', label: t('Leinwand'), page: DEMO_SCREEN_PAGE },
		{ key: 'network', label: t('Netzwerk'), page: DEMO_NETWORK_PAGE },
		{ key: 'music', label: t('Musik'), page: DEMO_MUSIC_PAGE },
		{ key: 'climate', label: t('Thermostat'), page: DEMO_CLIMATE_PAGE },
		{ key: 'alarm', label: t('Alarm'), page: DEMO_ALARM_PAGE },
		{ key: 'robot', label: t('Saugroboter'), page: DEMO_ROBOT_PAGE },
		{ key: 'valetudo', label: 'Valetudo', page: DEMO_VALETUDO_PAGE },
		{ key: 'car', label: t('Auto'), page: DEMO_CAR_PAGE },
		{ key: 'byd', label: 'BYD', page: DEMO_BYD_PAGE },
		{ key: 'chart', label: t('Diagramm'), page: DEMO_CHART_PAGE },
		{ key: 'schedule', label: t('Zeitplan'), page: DEMO_SCHEDULE_PAGE },
		{ key: 'details', label: t('Details'), page: DEMO_DETAILS_PAGE },
		{ key: 'service', label: t('Service'), page: DEMO_SERVICE_PAGE },
	];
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
	/** the garbage page with a collection tomorrow, in place of the live data */
	const [example, setExample] = useState(false);
	const live = useLive();
	const now = useNow();
	const [confirm, confirmDialog] = useConfirm();
	const typesRef = useRef<HTMLDivElement>(null);
	const propsRef = useRef<HTMLDivElement>(null);
	const index = Math.min(selected, pages.length - 1);
	const page: PageConfig | undefined = pages[index];

	useEffect(() => {
		const at = pages.findIndex(entry => entry.id === props.focusId);
		if (at >= 0) {
			setSelected(at);
			setDesigning(!!props.focusDesign);
		}
	}, [props.focusId, props.focusAt]);

	const patch = (changes: Partial<PageConfig>): void =>
		onChange(pages.map((entry, i) => (i === index ? { ...entry, ...changes } : entry)));
	const patchTrash = (changes: Partial<TrashConfig>): void => patch({ trash: { ...page?.trash, ...changes } });
	const swap = (at: number, target: number): void => {
		const next = [...pages];
		[next[at], next[target]] = [next[target], next[at]];
		onChange(next);
		setSelected(target);
	};
	// on narrow screens the settings are below the list: bring them into view
	const showProps = (): void => {
		setTimeout(() => propsRef.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() }), 0);
	};
	const togglePicking = (): void => {
		setPicking(!picking);
		if (!picking) {
			setTimeout(() => typesRef.current?.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() }), 0);
		}
	};
	const add = (type: PageType): void => {
		const name = TYPE_INFO[type].label.toUpperCase();
		const entry: PageConfig = { id: newId(name, pages), name, type };
		if (type === 'trash') {
			entry.trash = { banner: true };
		}
		if (type === 'energy') {
			entry.energy = { view: 'house' };
		}
		onChange([...pages, entry]);
		setSelected(pages.length);
		setPicking(false);
		showProps();
	};
	const addDemo = (demo: PageConfig): void => {
		const entry: PageConfig = { ...demo, id: newId(demo.name, pages) };
		onChange([...pages, entry]);
		setSelected(pages.length);
		setPicking(false);
		showProps();
	};
	/**
	 * room pages and tile pages with a tile that opens a page
	 *
	 * @param id id of the page
	 */
	const tilesTo = (id: string): string[] => [
		...rooms
			.filter(room => room.tiles?.some(tile => tile.pageId === id))
			.map(room => t('Raumseite „%s“', room.name)),
		...pages
			.filter(entry => entry.tiles?.some(tile => tile.pageId === id))
			.map(entry => t('Seite „%s“', entry.name)),
	];
	const remove = (): void =>
		confirm({
			title: t('Seite „%s“ löschen?', page?.name),
			text: [
				page?.type === 'network'
					? t('Alle Einstellungen der Seite und das WLAN-Passwort gehen verloren.')
					: t('Alle Einstellungen der Seite gehen verloren.'),
				...(page && tilesTo(page.id).length > 0
					? [t('Kacheln, die sie öffnen: %s.', tilesTo(page.id).join(', '))]
					: []),
			].join(' '),
			ok: t('Löschen'),
			run: () => {
				const rest = pages.filter((_, i) => i !== index);
				if (page?.type === 'network' && props.onSecrets) {
					props.onSecrets(rest, withSecret(props.secrets, page.id, ''));
				} else {
					onChange(rest);
				}
				setSelected(Math.max(0, index - 1));
				setDesigning(false);
			},
		});
	const status = (entry: PageConfig): string =>
		entry.type === 'trash'
			? `trashschedule.${entry.trash?.instance ?? 0}`
			: entry.type === 'departures'
				? (entry.departures?.source ?? 'dbtimetables')
				: entry.type === 'energy' || entry.type === 'wallbox'
					? TYPE_INFO[entry.type].label
					: entry.type === 'service'
						? t('mit PIN')
						: entry.type === 'music'
							? t('%s Player', (entry.music?.players ?? []).length)
							: entry.type === 'network'
								? entry.network?.ssid || t('Netzwerk')
								: entry.type === 'screen'
									? entry.screen?.room || t('Leinwand')
									: entry.type === 'shutters'
										? t('%s Rollos', (entry.shutters?.items ?? []).length)
										: entry.type === 'climate'
											? t('%s Heizkreise', (entry.climate?.zones ?? []).length)
											: entry.type === 'schedule'
												? t('%s Zeiten', (entry.schedule?.items ?? []).length)
												: entry.type === 'alarm' || entry.type === 'chart'
													? TYPE_INFO[entry.type].label
													: entry.type === 'robot'
														? entry.robot?.kind === 'valetudo'
															? 'Valetudo'
															: t('%s Räume', (entry.robot?.rooms ?? []).length)
														: entry.type === 'car'
															? entry.car?.kind === 'byd'
																? 'BYD'
																: TYPE_INFO.car.label
															: t('%s Kacheln', (entry.tiles ?? []).length);

	if (
		designing &&
		page &&
		(page.type === 'climate' || page.type === 'alarm' || page.type === 'chart' || page.type === 'schedule')
	) {
		return (
			<DrawnEditor
				page={page}
				accent={props.accent}
				hasPin={props.hasPin}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
			/>
		);
	}

	if (designing && page?.type === 'energy') {
		return (
			<EnergyEditor
				page={page}
				pages={pages}
				accent={props.accent}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
			/>
		);
	}

	if (designing && page?.type === 'wallbox') {
		return (
			<WallboxEditor
				page={page}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
			/>
		);
	}

	if (designing && page?.type === 'robot') {
		return (
			<RobotEditor
				page={page}
				accent={props.accent}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
				socket={props.socket}
				onTilePage={tiles => {
					const name = t('REINIGUNG');
					onChange([
						...pages,
						{ id: newId(name, pages), name, type: 'tiles', tiles: tiles.slice(0, MAX_ROOM_TILES) },
					]);
					setSelected(pages.length);
				}}
			/>
		);
	}

	if (designing && page?.type === 'car') {
		return (
			<CarEditor
				page={page}
				accent={props.accent}
				hasPin={props.hasPin}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
				socket={props.socket}
			/>
		);
	}

	if (designing && page?.type === 'music') {
		return (
			<MusicEditor
				page={page}
				pages={pages}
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
				accent={props.accent}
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
				accent={props.accent}
				onPatch={patch}
				onBack={() => setDesigning(false)}
				onPick={onPick}
			/>
		);
	}

	if (designing && page?.type === 'tiles') {
		return (
			<RoomPageEditor
				heading={t('Seite: %s', page.name)}
				title={page.name}
				chipText=""
				tiles={normalizeTiles(page.tiles ?? [])}
				linkPages={pages}
				ownPageId={page.id}
				onOpenPage={id => setSelected(pages.findIndex(entry => entry.id === id))}
				hasPin={props.hasPin}
				onTiles={next => patch({ tiles: next })}
				onPick={onPick}
				backLabel={t('← Seiten')}
				onBack={() => setDesigning(false)}
			/>
		);
	}

	if (designing && page?.type === 'trash') {
		const config = page.trash;
		const shown = example
			? buildTrashPage(config, sample(), SAMPLE_NOW)
			: buildTrashPage(config, live(trashJsonId(config)), now);
		return (
			<div>
				<EditorHeader
					title={t('Seite: %s', page.name)}
					onBack={() => setDesigning(false)}
				>
					<span style={{ flexGrow: 1 }} />
					<button
						type="button"
						className={`ns-btn${example ? ' on' : ''}`}
						aria-pressed={example}
						title={t('Zeigt die große Karte mit erfundenen Terminen statt der Live-Daten')}
						onClick={() => setExample(!example)}
					>
						{t('Beispiel: morgen Abholung')}
					</button>
				</EditorHeader>
				<div className="ns-editor">
					<div>
						<PreviewFrame>
							<TrashPreview page={shown} />
						</PreviewFrame>
						<p className="ns-hint">
							{t(
								'Vorschau des Panels, vergrößert, mit Live-Daten. Die große Karte erscheint, sobald eine Abholung ansteht; sonst zeigt die Seite nur die Liste.',
							)}
						</p>
					</div>
					<div className="ns-props">
						<h3>{t('Datenquelle')}</h3>
						<p className="ns-hint">
							{t(
								'Die Termine kommen aus dem Adapter trashschedule, der seinen Kalender über den iCal-Adapter bekommt.',
							)}
						</p>
						<label className="ns-field">
							{t('Instanz von trashschedule')}
							<NumberField
								value={config?.instance ?? 0}
								min={0}
								integer
								onCommit={value => patchTrash({ instance: value })}
							/>
						</label>
						<label className="ns-field">
							{t('Tonnen (leer = alle)')}
							<input
								value={(config?.types ?? []).join(', ')}
								placeholder={t('Biotonne, Papiertonne')}
								onChange={e =>
									patchTrash({
										types: e.target.value
											.split(',')
											.map(name => name.trim())
											.filter(name => name !== ''),
									})
								}
							/>
							<small>{t('Namen so, wie sie in trashschedule heißen. Die Farben kommen von dort.')}</small>
						</label>
						<h3>{t('Anzeige')}</h3>
						<label className="ns-field">
							{t('Zeilen in der Liste')}
							<select
								value={Math.min(4, Math.max(3, config?.rows ?? 4))}
								onChange={e => patchTrash({ rows: Number(e.target.value) })}
							>
								<option value={4}>4</option>
								<option value={3}>3</option>
							</select>
						</label>
						<Switch
							label={t('Große Karte bei Abholung heute oder morgen')}
							on={config?.banner !== false}
							onChange={on => patchTrash({ banner: on })}
						/>
						<Switch
							label={t('Knopf „Rausgestellt“')}
							help={t('Merkt sich, bis die Tonne geleert ist.')}
							on={config?.button !== false}
							onChange={on => patchTrash({ button: on })}
						/>
						<label className="ns-field">
							{t('Erinnerung ab (Uhr am Vortag)')}
							<input
								type="time"
								value={config?.remindFrom ?? '18:00'}
								onChange={e => patchTrash({ remindFrom: e.target.value || undefined })}
							/>
						</label>
						<label className="ns-field">
							{t('„bis … raus“ in der Karte')}
							<input
								type="time"
								value={config?.outBy ?? '06:00'}
								onChange={e => patchTrash({ outBy: e.target.value || undefined })}
							/>
						</label>
					</div>
				</div>
			</div>
		);
	}

	if (designing && page?.type === 'departures') {
		const config = page.departures;
		const shown = buildDeparturesPage(config, live(departuresId(config)), now);
		const patchDep = (changes: Partial<DeparturesConfig>): void => patch({ departures: { ...config, ...changes } });
		const source = config?.source ?? 'dbtimetables';
		return (
			<div>
				<EditorHeader
					title={t('Seite: %s', page.name)}
					onBack={() => setDesigning(false)}
				/>
				<div className="ns-editor">
					<div>
						<PreviewFrame>
							<DeparturesPreview page={shown} />
						</PreviewFrame>
						<p className="ns-hint">
							{t(
								'Vorschau des Panels, vergrößert, mit Live-Daten. Ein „+3“ ist die Verspätung in Minuten, eine ausfallende Fahrt ist durchgestrichen und mit „Fällt aus“ markiert.',
							)}
						</p>
					</div>
					<div className="ns-props">
						<h3>{t('Datenquelle')}</h3>
						<label className="ns-field">
							{t('Adapter')}
							<select
								value={source}
								onChange={e => patchDep({ source: e.target.value as DeparturesConfig['source'] })}
							>
								<option value="dbtimetables">{t('dbtimetables (Deutsche Bahn)')}</option>
								<option value="public-transport">{t('public-transport (HAFAS, EFA, MOTIS …)')}</option>
							</select>
						</label>
						<label className="ns-field">
							{t('Instanz')}
							<NumberField
								value={config?.instance ?? 0}
								min={0}
								integer
								onCommit={value => patchDep({ instance: value })}
							/>
						</label>
						<label className="ns-field">
							{source === 'dbtimetables' ? t('Nummer der Abfahrtstafel') : t('ID der Haltestelle')}
							<input
								value={config?.station ?? ''}
								placeholder={source === 'dbtimetables' ? '0' : '900350163'}
								onChange={e => patchDep({ station: e.target.value.trim() })}
							/>
							<small>
								{source === 'dbtimetables'
									? t('Aus dem Objektbaum: dbtimetables.0.DepartureTimetable0 → die Zahl am Ende.')
									: t('Aus dem Objektbaum: public-transport.0.Stations.<ID>.json.')}
							</small>
						</label>
						<h3>{t('Anzeige')}</h3>
						<TextField
							label={t('Name der Haltestelle (Kopfzeile)')}
							value={config?.label}
							limit={9}
							hard
							placeholder={t('Hbf')}
							help={t('Erscheint als „ab Hbf“.')}
							onChange={label => patchDep({ label })}
						/>
						<label className="ns-field">
							{t('Zeilen')}
							<select
								value={Math.min(4, Math.max(3, config?.rows ?? DEFAULT_ROWS))}
								onChange={e => patchDep({ rows: Number(e.target.value) })}
							>
								<option value={4}>4</option>
								<option value={3}>3</option>
							</select>
						</label>
						<p className="ns-hint">
							{t(
								'Gelesen wird der JSON-Datenpunkt der Haltestelle. Bei public-transport muss er „Raw data of all departures“ liefern.',
							)}
						</p>
					</div>
				</div>
			</div>
		);
	}

	const openedBy = page
		? rooms
				.filter(room => opensOf(room) === `page:${page.id}`)
				.map(room => t('Kachel „%s“%s', room.name, room.floor ? ` (${room.floor})` : ''))
				.concat(tilesTo(page.id))
		: [];

	// the order only counts in the menu, so only its pages have arrows; new pages end up at the end of the menu
	const inMenu = pages.flatMap((entry, i) => (entry.menu === false ? [] : [i]));
	const notInMenu = pages.flatMap((entry, i) => (entry.menu === false ? [i] : []));
	const arrow = (i: number, target: number | undefined, up: boolean): React.JSX.Element => (
		<button
			type="button"
			className="ns-btn icon"
			aria-label={up ? t('%s nach oben', pages[i].name) : t('%s nach unten', pages[i].name)}
			title={up ? t('Nach oben') : t('Nach unten')}
			disabled={target === undefined}
			onClick={() => target !== undefined && swap(i, target)}
		>
			{up ? '↑' : '↓'}
		</button>
	);
	const pageRow = (i: number, before?: number, after?: number): React.JSX.Element => {
		const entry = pages[i];
		return (
			<div
				key={entry.id}
				className={`ns-pagerow${i === index ? ' active' : ''}`}
			>
				<button
					type="button"
					className="ns-pagerow-main"
					aria-current={i === index ? 'true' : undefined}
					onClick={() => {
						setSelected(i);
						showProps();
					}}
				>
					<span
						className="ns-pageicon"
						aria-hidden="true"
					>
						<span className="ns-mdi">{symbolGlyph(pageSymbol(entry))}</span>
					</span>
					<span className="ns-pagename">
						<strong>{entry.name}</strong>
						<small>{TYPE_INFO[entry.type].kind}</small>
					</span>
					<span className="ns-pagestatus">{status(entry)}</span>
				</button>
				{entry.menu !== false && arrow(i, before, true)}
				{entry.menu !== false && arrow(i, after, false)}
			</div>
		);
	};

	return (
		<div className="ns-card">
			<div className="ns-toolbar">
				{props.onBackToTile && (
					<button
						type="button"
						className="ns-btn"
						onClick={props.onBackToTile}
					>
						{t('← Zur Kachel')}
					</button>
				)}
				<h2 style={{ margin: 0 }}>{t('Seiten')}</h2>
				<span style={{ flexGrow: 1 }} />
				<button
					type="button"
					className="ns-btn primary"
					aria-expanded={picking}
					onClick={togglePicking}
				>
					{t('＋ Seite')}
				</button>
				{props.demo && (
					<select
						className="ns-demo"
						aria-label={t('Demo-Seite hinzufügen')}
						title={t('Dev-Server: Seite mit Demo-Datenpunkten')}
						value=""
						onChange={e => {
							const demo = demoPages().find(entry => entry.key === e.target.value);
							if (demo) {
								addDemo(demo.page);
							}
						}}
					>
						<option value="">{t('＋ Demo-Seite …')}</option>
						{demoPages().map(entry => (
							<option
								key={entry.key}
								value={entry.key}
							>
								{entry.label}
							</option>
						))}
					</select>
				)}
			</div>
			<p className="ns-hint">
				{t(
					'Seiten zeigen alles, was keine Kachel im Grundriss ist: Müll, Wallbox, Energie und so weiter. Sie erscheinen im Seitenmenü des Panels und lassen sich von jeder Kachel im Grundriss aus öffnen.',
				)}
			</p>
			{picking && (
				<div
					ref={typesRef}
					className="ns-canvas ns-picker"
				>
					<div className="ns-props-head">
						<h3 className="ns-title">{t('Neue Seite: Art wählen')}</h3>
						<button
							type="button"
							className="ns-btn"
							onClick={() => setPicking(false)}
						>
							{t('Abbrechen')}
						</button>
					</div>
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
					</div>
				</div>
			)}
			<div className={pages.length > 0 ? 'ns-split' : undefined}>
				<div>
					{pages.length === 0 && !picking && (
						<Empty
							text={t(
								'Noch keine Seite. Seiten zeigen am Panel zum Beispiel Müll, Energie, Rollos oder Musik und erscheinen im Seitenmenü.',
							)}
							action={t('＋ Erste Seite anlegen')}
							onAction={togglePicking}
						/>
					)}
					{inMenu.length > 0 && (
						<>
							<h3 className="ns-listhead">
								{t('Im Menü')} <small>{t('in dieser Reihenfolge am Panel')}</small>
							</h3>
							{inMenu.map((i, at) => pageRow(i, inMenu[at - 1], inMenu[at + 1]))}
						</>
					)}
					{notInMenu.length > 0 && (
						<>
							<h3 className="ns-listhead">
								{t('Nicht im Menü')} <small>{t('nur über Kacheln oder langen Druck erreichbar')}</small>
							</h3>
							{notInMenu.map(i => pageRow(i))}
						</>
					)}
				</div>

				{page && (
					<div
						ref={propsRef}
						className="ns-props"
					>
						<h3>{t('Seite: %s', page.name)}</h3>
						<TextField
							label={t('Name (Titel auf dem Panel)')}
							value={page.name}
							limit={12}
							hard
							onChange={name => patch({ name })}
						/>
						<label className="ns-field">
							{t('Art')}
							<select
								value={page.type}
								disabled
							>
								<option value={page.type}>{TYPE_INFO[page.type].kind}</option>
							</select>
						</label>
						<SymbolPicker
							label={t('Symbol im Menü')}
							value={page.symbol}
							none={t('Standard')}
							pictures={PAGE_ICONS.map(icon => ({
								name: icon,
								label: t('Bild %s', ICON_LABELS[icon]),
								node: <span className="ns-mdi">{symbolGlyph(ICON_SYMBOLS[icon])}</span>,
								on: page.icon === icon,
								choose: () => patch({ icon, symbol: undefined }),
							}))}
							reset={{
								name: 'standard',
								label: t('Standard'),
								node: (
									<span className="ns-mdi">
										{symbolGlyph(pageSymbol({ ...page, icon: undefined, symbol: undefined }))}
									</span>
								),
								on: !page.icon,
								choose: () => patch({ icon: undefined, symbol: undefined }),
							}}
							onChange={name => patch({ symbol: name })}
						/>
						<Switch
							label={t('Im Seitenmenü zeigen')}
							on={page.menu !== false}
							onChange={on => patch({ menu: on ? undefined : false })}
						/>
						{page.type === 'service' ? (
							<Switch
								label={t('Mit langem Druck öffnen (Titel im Grundriss, 1 Sekunde)')}
								on={page.longPress === true}
								onChange={on => patch({ longPress: on ? true : undefined })}
							/>
						) : (
							<Switch
								label={t('PIN verlangen')}
								on={page.pin === true}
								onChange={on => patch({ pin: on ? true : undefined })}
							/>
						)}
						{pageNeedsPin(page) && !props.hasPin && (
							<p className="ns-warn">
								{t(
									'⚠ Noch keine PIN gesetzt: Die Seite bleibt am Panel gesperrt. Die PIN steht unter Anzeige.',
								)}
							</p>
						)}
						{page.type === 'trash' && (
							<Switch
								label={t('Bei Ereignis automatisch öffnen (z. B. Müll morgen)')}
								on={page.autoOpen === true}
								onChange={on => patch({ autoOpen: on ? true : undefined })}
							/>
						)}
						<div className="ns-field">
							{t('Geöffnet von')}
							{page.menu !== false && <span>{t('Seitenmenü')}</span>}
							{openedBy.map(text => (
								<span key={text}>{text}</span>
							))}
							<small>{t('Im Grundriss: Kachel wählen, dann „Antippen im Grundriss“ → Seite.')}</small>
						</div>
						{page.type !== 'service' && (
							<button
								type="button"
								className="ns-btn primary"
								onClick={() => setDesigning(true)}
							>
								{t('Seite gestalten →')}
							</button>
						)}
						<div className="ns-chips">
							<button
								type="button"
								className="ns-btn danger"
								onClick={remove}
							>
								{t('Seite löschen')}
							</button>
						</div>
					</div>
				)}
			</div>
			{confirmDialog}
		</div>
	);
}
