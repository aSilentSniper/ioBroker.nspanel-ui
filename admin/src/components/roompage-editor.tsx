import React, { useRef, useState } from 'react';
import SymbolPicker from './symbol-picker';
import { robotCommands } from '../../../src/lib/robotpage';
import { useConfirm } from './confirm';
import { DEFAULT_THEME } from '../../../src/lib/protocol';
import {
	MAX_TILE_PAGES,
	TILE_TYPES,
	TILES_PER_PAGE,
	type RoomTileConfig,
	type TileType,
} from '../../../src/lib/floorplan';
import {
	buildTilesPage,
	emptyIds,
	MULTI_TILES,
	pageOfSlot,
	symbolPlace,
	TILE_LABELS,
	tileHasSettings,
	CHARGE_RED,
	chargeBar,
	pageTileTexts,
	tileRect,
	tileTexts,
	timerIdleText,
	withoutTypeSettings,
} from '../../../src/lib/roompage';
import { symbolGlyph } from '../../../src/lib/symbols';
import EditorHeader from './editor-header';
import IdField from './id-field';
import IdListField from './id-list-field';
import NumberField from './number-field';
import TextField from './text-field';
import PanelHeader from './panel-header';
import PanelText from './panel-text';
import { useChartPoints, useLive, useNow } from './live';
import { pageTileInfo } from '../../../src/lib/pagestatus';
import { ALARM_RED, ALIGN, FONT, rgb565ToHex } from '../../../src/lib/draw';
import type { PageConfig } from '../../../src/lib/pages';
import { pageNeedsPin } from '../../../src/lib/pinpage';
import { pageTypeLabel } from './page-types';
import { linkScreenTiles } from '../../../src/lib/screenpage';
import { t } from '../../../src/lib/i18n';

interface Props {
	/** page title in the toolbar, e.g. "Raumseite: WOHNEN" */
	heading: string;
	/** title drawn in the picture */
	title: string;
	/** text of the chip on the right, empty for none */
	chipText: string;
	/** tiles with their place on the screen */
	tiles: (RoomTileConfig & { slot: number })[];
	onTiles: (tiles: RoomTileConfig[]) => void;
	onPick: (current: string, apply: (id: string) => void) => void;
	/** pages a tile can open */
	linkPages?: PageConfig[];
	/** id of the page these tiles are on: they do not open it themselves */
	ownPageId?: string;
	/** jumps to the editor of a page a tile opens */
	onOpenPage?: (id: string) => void;
	/** a PIN is set, without one protected tiles stay locked */
	hasPin: boolean;
	/** label of the back button */
	backLabel?: string;
	onBack?: () => void;
	/** toolbar in place of the back button and the heading */
	toolbar?: React.ReactNode;
	/** draws another header into the picture, with the page like 1/2 if there are several */
	head?: (turn: string | undefined) => React.ReactNode;
	/** extra fields under the tiles (header datapoints of a room) */
	extra?: (
		idField: (label: string, value: string, set: (id: string) => void) => React.JSX.Element,
	) => React.ReactNode;
}

/** allowed values of the number fields: smallest and largest */
const NUMBER_LIMITS: Record<'dimMax' | 'ctMin' | 'ctMax' | 'speeds' | 'minutes', [number, number | undefined]> = {
	dimMax: [1, undefined],
	ctMin: [0, undefined],
	ctMax: [0, undefined],
	speeds: [1, 5],
	minutes: [1, 999],
};

const C = { ...DEFAULT_THEME, accent: 'var(--panel-accent)' };

const HINTS: Record<TileType, string> = {
	get light(): string {
		return t('Lampen (boolean). Antippen schaltet alle.');
	},
	get socket(): string {
		return t('Steckdosen (boolean). Antippen schaltet alle.');
	},
	get shutter(): string {
		return t('Position 0–100 (100 = offen). Die Pfeile setzen 100 oder 0.');
	},
	get heating(): string {
		return t('Solltemperatur (Zahl). − und + ändern in 0,5-Schritten.');
	},
	get music(): string {
		return t('Wiedergabe (boolean). Antippen schaltet um.');
	},
	get screen(): string {
		return t('Mit Leinwand-Seite: Antippen öffnet sie. Ohne: Antippen schaltet den Datenpunkt um (true = unten).');
	},
	get window(): string {
		return t('Fensterkontakte (true = offen). Nur Anzeige.');
	},
	get value(): string {
		return t(
			'Beliebiger Datenpunkt als Anzeige (Zahl, Text oder boolean), z. B. Wallbox-Leistung. Einheit und Titel unten.',
		);
	},
	get switch(): string {
		return t('Beliebiger Datenpunkt mit true/false, z. B. Wallbox laden. Antippen schaltet um.');
	},
	get button(): string {
		return t(
			'Für Taster und Szenen, schaltet nicht um. Antippen schreibt kurz true, dann wieder false. Szenen und eigene Werte bleiben stehen.',
		);
	},
	get fan(): string {
		return t('An/Aus (boolean). Antippen schaltet, langes Drücken zeigt die Stufen.');
	},
	get select(): string {
		return t('Datenpunkt mit festen Werten. Antippen öffnet die Auswahl.');
	},
	get timer(): string {
		return t('Countdown auf dem Panel, piept am Ende. Datenpunkt optional: wird am Ende auf true gesetzt.');
	},
	get lock(): string {
		return t('true = abgeschlossen. Antippen öffnet die Steuerung.');
	},
	get page(): string {
		return t('Öffnet eine Seite und zeigt vorher ihren Status. In Akzentfarbe, wenn die Seite etwas meldet.');
	},
};

/**
 * The room page as on the panel (480 x 320): tiles are selected and configured right in the picture.
 *
 * @param props rooms, the room to edit and handlers
 */
export default function RoomPageEditor(props: Props): React.JSX.Element {
	const { onPick, tiles } = props;
	const [slot, setSlot] = useState(0);
	const dragFrom = useRef<number | null>(null);
	const svgRef = useRef<SVGSVGElement>(null);
	const [confirm, confirmDialog] = useConfirm();
	const tileAt = (place: number): (RoomTileConfig & { slot: number }) | undefined =>
		tiles.find(entry => entry.slot === place);
	const tile = tileAt(slot);
	const live = useLive();
	const points = useChartPoints(live);
	const now = useNow();
	// what the panel shows right now; tiles of a screen or music page take their datapoint from it
	const shown = buildTilesPage(
		'',
		'',
		linkScreenTiles(tiles, props.linkPages ?? []),
		live,
		entry => (entry.type === 'timer' ? timerIdleText(entry.minutes) : ''),
		id =>
			pageTileInfo(
				(props.linkPages ?? []).find(page => page.id === id),
				live,
				now,
				{
					points,
					schedule: page => page.schedule?.items ?? [],
				},
			),
	).tiles;
	/** pages added here that have no tile yet */
	const [added, setAdded] = useState(1);
	const used = [...new Set(tiles.map(entry => pageOfSlot(entry.slot)))].sort((a, b) => a - b);
	const pageCount = Math.max(added, pageOfSlot(slot) + 1, ...used.map(entry => entry + 1));
	const pageIndex = pageOfSlot(slot);
	/** first place of the page that is shown */
	const first = pageIndex * TILES_PER_PAGE;
	const places = Array.from({ length: TILES_PER_PAGE }, (_, i) => first + i);
	const freeOn = (target: number): number | undefined =>
		Array.from({ length: TILES_PER_PAGE }, (_, i) => target * TILES_PER_PAGE + i).find(place => !tileAt(place));

	const linkable = (type: TileType): PageConfig[] =>
		(props.linkPages ?? []).filter(page =>
			type === 'page' ? page.id !== props.ownPageId : page.type === (type === 'heating' ? 'climate' : type),
		);
	/** rooms and buttons of the robots, for tiles of the kind button */
	const robotButtons =
		tile?.type === 'button'
			? (props.linkPages ?? [])
					.filter(page => page.type === 'robot')
					.flatMap(page => robotCommands(page.robot, live).map(entry => ({ ...entry, page: page.name })))
			: [];
	const setTiles = (next: RoomTileConfig[]): void => props.onTiles(next);
	const patchTile = (patch: Partial<RoomTileConfig>): void =>
		setTiles(tiles.map(entry => (entry.slot === slot ? { ...entry, ...patch } : entry)));
	/**
	 * moves the selected tile to another place; a tile that is there swaps with it
	 *
	 * @param target
	 */
	const moveTo = (target: number): void => {
		if (!tile || target < 0 || target >= pageCount * TILES_PER_PAGE || target === slot) {
			return;
		}
		setTiles(
			tiles.map(entry =>
				entry.slot === slot ? { ...entry, slot: target } : entry.slot === target ? { ...entry, slot } : entry,
			),
		);
		setSlot(target);
	};
	const titleOf = (entry: RoomTileConfig): string =>
		entry.name ||
		(entry.type === 'page' && (props.linkPages ?? []).find(page => page.id === entry.pageId)?.name) ||
		TILE_LABELS[entry.type];
	/** page the selected tile opens */
	const target = (props.linkPages ?? []).find(page => page.id === tile?.pageId);
	const column = slot % 3;
	const turn =
		used.length > 1 && used.includes(pageIndex) ? `${used.indexOf(pageIndex) + 1}/${used.length}` : undefined;
	const lowerRow = slot - first >= 3;

	/** deletes the page that is shown with its tiles, the ones behind it move up */
	const deletePage = (): void => {
		const lost = tiles.filter(entry => pageOfSlot(entry.slot) === pageIndex);
		const run = (): void => {
			if (tiles.some(entry => entry.slot >= first)) {
				setTiles(
					tiles
						.filter(entry => pageOfSlot(entry.slot) !== pageIndex)
						.map(entry =>
							pageOfSlot(entry.slot) > pageIndex
								? { ...entry, slot: entry.slot - TILES_PER_PAGE }
								: entry,
						),
				);
			}
			setAdded(pageCount - 1);
			setSlot(Math.max(0, pageIndex - 1) * TILES_PER_PAGE);
		};
		if (lost.length === 0) {
			run();
			return;
		}
		confirm({
			title: t('Seite %s löschen?', pageIndex + 1),
			text: t('Ihre Kacheln gehen verloren: %s', lost.map(titleOf).join(', ')),
			ok: t('Löschen'),
			run,
		});
	};

	const placeAt = (event: React.PointerEvent): number => {
		const box = svgRef.current!.getBoundingClientRect();
		const x = ((event.clientX - box.left) * 480) / box.width;
		const y = ((event.clientY - box.top) * 320) / box.height;
		for (const i of places) {
			const [tx, ty, tw, th] = tileRect(i);
			if (x >= tx && x < tx + tw && y >= ty && y < ty + th) {
				return i;
			}
		}
		return -1;
	};

	const idField = (label: string, value: string, set: (id: string) => void): React.JSX.Element => (
		<IdField
			label={label}
			value={value}
			onChange={set}
			onPick={onPick}
		/>
	);

	const number = (
		key: 'dimMax' | 'ctMin' | 'ctMax' | 'speeds' | 'minutes',
		label: string,
		placeholder: string,
	): React.JSX.Element => (
		<label className="ns-field">
			{label}
			<NumberField
				value={tile?.[key]}
				min={NUMBER_LIMITS[key][0]}
				max={NUMBER_LIMITS[key][1]}
				integer={key === 'speeds' || key === 'minutes'}
				optional
				placeholder={placeholder}
				onCommit={value => patchTile({ [key]: value })}
			/>
		</label>
	);

	return (
		<div>
			{props.toolbar ? (
				<div className="ns-toolbar">{props.toolbar}</div>
			) : (
				<EditorHeader
					title={props.heading}
					backLabel={props.backLabel}
					onBack={() => props.onBack?.()}
				/>
			)}

			<div className="ns-editor">
				<div>
					<div
						className="ns-chips"
						role="group"
						aria-label={t('Seiten der Kacheln')}
						style={{ marginBottom: 12 }}
					>
						{pageCount > 1 &&
							Array.from({ length: pageCount }, (_, i) => (
								<button
									key={i}
									type="button"
									className={`ns-btn${i === pageIndex ? ' on' : ''}`}
									aria-pressed={i === pageIndex}
									onClick={() => {
										// a new page stays while others are looked at
										setAdded(pageCount);
										setSlot(i * TILES_PER_PAGE);
									}}
								>
									{t('Seite %s', i + 1)}
								</button>
							))}
						{pageCount < MAX_TILE_PAGES && (
							<button
								type="button"
								className="ns-btn"
								onClick={() => {
									setAdded(pageCount + 1);
									setSlot(pageCount * TILES_PER_PAGE);
								}}
							>
								{t('＋ Seite')}
							</button>
						)}
						{pageCount > 1 && (
							<button
								type="button"
								className="ns-btn danger"
								onClick={deletePage}
							>
								{t('Seite löschen')}
							</button>
						)}
					</div>
					<div className="ns-canvas">
						<svg
							ref={svgRef}
							viewBox="0 0 480 320"
							data-testid="roompage"
							style={{
								background: C.bg,
								fontFamily: 'Manrope, Arial, sans-serif',
								touchAction: 'none',
								userSelect: 'none',
							}}
							onPointerUp={event => {
								const from = dragFrom.current;
								dragFrom.current = null;
								const to = placeAt(event);
								if (from !== null && to >= 0 && to !== from && tileAt(from)) {
									// drag and drop: same as the arrow buttons
									setTiles(
										tiles.map(entry =>
											entry.slot === from
												? { ...entry, slot: to }
												: entry.slot === to
													? { ...entry, slot: from }
													: entry,
										),
									);
									setSlot(to);
								}
							}}
						>
							{props.head ? (
								props.head(turn)
							) : (
								<PanelHeader
									title={props.title.toUpperCase()}
									chip={props.chipText}
									turn={turn}
								/>
							)}
							{places.map(i => {
								const [x, y, w, h] = tileRect(i);
								const entry = tileAt(i);
								const view = shown.find(built => built.slot === i);
								const texts = view && tileTexts(view);
								const place = view && symbolPlace(view);
								const bar = view?.page && chargeBar(view, view.page);
								const alarm = view?.page?.attention === 'alarm';
								const fill = alarm ? ALARM_RED : view?.active ? C.accent : C.tile;
								const ink = view?.active ? 'var(--panel-on-accent)' : C.text;
								const sub = view?.active ? 'var(--panel-on-accent)' : C.muted;
								const roleColor =
									view?.role === 'accent' && !view.active
										? C.accent
										: view?.role === 'ok'
											? C.ok
											: view?.role === 'warn'
												? C.warn
												: ink;
								return (
									<g
										key={i}
										style={{ cursor: 'pointer' }}
										onPointerDown={event => {
											// no text selection while dragging
											event.preventDefault();
											dragFrom.current = entry ? i : null;
											setSlot(i);
										}}
									>
										<rect
											x={x}
											y={y}
											width={w}
											height={h}
											rx={16}
											fill={view ? fill : 'transparent'}
											stroke={view ? 'none' : C.muted}
											strokeDasharray={view ? undefined : '5 4'}
										/>
										{view && texts ? (
											<>
												{view.page &&
													pageTileTexts(view, view.page).map((text, n) => (
														<PanelText
															key={n}
															x={text.x}
															y={text.y}
															w={text.w}
															h={text.h}
															font={text.font}
															align={text.align}
															fill={
																alarm
																	? C.text
																	: view.active
																		? 'var(--panel-on-accent)'
																		: {
																				text: C.text,
																				soft: C.muted,
																				mark: C.accent,
																				alert: rgb565ToHex(CHARGE_RED),
																			}[text.ink]
															}
														>
															{text.text}
														</PanelText>
													))}
												{bar && (
													<>
														<rect
															x={bar.x}
															y={bar.y}
															width={bar.w}
															height={bar.h}
															rx={4}
															fill={C.tileAlt}
														/>
														{bar.filled > 0 && (
															<rect
																x={bar.x}
																y={bar.y}
																width={bar.filled}
																height={bar.h}
																rx={4}
																fill={bar.low ? rgb565ToHex(CHARGE_RED) : C.ok}
															/>
														)}
													</>
												)}
												{!view.page &&
													[texts.label, texts.sub].map(
														(text, n) =>
															text && (
																<PanelText
																	key={n}
																	x={text.x}
																	y={text.y}
																	w={text.w}
																	h={text.h}
																	font={text.font}
																	fill={sub}
																>
																	{text.text}
																</PanelText>
															),
													)}
												{view.icon && place && (
													<PanelText
														x={place.x}
														y={place.y}
														w={place.size}
														h={place.size}
														font={FONT.mdi}
														fill={sub}
														align={ALIGN.center}
													>
														{symbolGlyph(view.icon) ?? ''}
													</PanelText>
												)}
												<PanelText
													x={texts.value.x}
													y={texts.value.y}
													w={texts.value.w}
													h={texts.value.h}
													font={texts.value.font}
													fill={roleColor}
												>
													{texts.value.text}
												</PanelText>
												{view.buttons > 0 &&
													[0, 1].map(b => (
														<g key={b}>
															<rect
																x={x + 12 + b * 63}
																y={y + 80}
																width={57}
																height={28}
																rx={8}
																fill={C.tileAlt}
															/>
															<text
																x={x + 12 + b * 63 + 28.5}
																y={y + 100}
																fontSize={16}
																fontWeight={800}
																fill={C.text}
																textAnchor="middle"
															>
																{view.buttons === 1
																	? b === 0
																		? '▲'
																		: '▼'
																	: b === 0
																		? '−'
																		: '+'}
															</text>
														</g>
													))}
											</>
										) : (
											<text
												x={x + w / 2}
												y={y + h / 2 + 5}
												fontSize={14}
												fontWeight={700}
												fill={C.muted}
												textAnchor="middle"
											>
												{t('＋ Kachel')}
											</text>
										)}
										{i === slot && (
											<rect
												x={x - 2}
												y={y - 2}
												width={w + 4}
												height={h + 4}
												rx={18}
												fill="none"
												stroke="var(--select)"
												strokeWidth={3}
												style={{ pointerEvents: 'none' }}
											/>
										)}
									</g>
								);
							})}
						</svg>
					</div>
					<p className="ns-help">
						{t(
							'Kachel anklicken oder Platz in der Liste wählen = bearbeiten · leeren Platz anklicken = neue Kachel · die Werte sind live',
						)}
					</p>
					{pageCount > 1 && (
						<p className="ns-help">
							{props.head
								? t(
										'Am Panel blättert man durch Wischen oder mit einem Tipp auf den Titel. Leere Seiten erscheinen dort nicht.',
									)
								: t(
										'Am Panel blättert man mit dem Knopf oben rechts oder durch Wischen. Leere Seiten erscheinen dort nicht.',
									)}
						</p>
					)}
				</div>

				<div className="ns-props">
					<div
						className="ns-list"
						role="group"
						aria-label={t('Platz wählen')}
					>
						{places.map(i => {
							const entry = tileAt(i);
							return (
								<button
									key={i}
									type="button"
									aria-pressed={i === slot}
									className={i === slot ? 'on' : ''}
									onClick={() => setSlot(i)}
								>
									{t('Platz')} {i - first + 1}
									<small>{entry ? titleOf(entry) : t('leer')}</small>
								</button>
							);
						})}
					</div>
					{tile ? (
						<>
							<h3>
								{t('Kachel auf Platz')} {slot - first + 1}
							</h3>
							<label className="ns-field">
								{t('Art')}
								<select
									value={tile.type}
									onChange={e => {
										const type = e.target.value as TileType;
										if (tileHasSettings(tile)) {
											confirm({
												title: t('Kachel zu „%s“ ändern?', TILE_LABELS[type]),
												text: t(
													'Ihre Datenpunkte und Einstellungen gehen verloren. Titel und Symbol bleiben.',
												),
												ok: t('Ändern'),
												run: () => patchTile(withoutTypeSettings(type)),
											});
										} else {
											patchTile(withoutTypeSettings(type));
										}
									}}
								>
									{TILE_TYPES.map(type => (
										<option
											key={type}
											value={type}
										>
											{TILE_LABELS[type]}
										</option>
									))}
								</select>
								<small>{HINTS[tile.type]}</small>
							</label>
							{(tile.type === 'screen' ||
								tile.type === 'music' ||
								tile.type === 'heating' ||
								tile.type === 'page') && (
								<div className="ns-field">
									<label className="ns-field">
										{tile.type === 'heating'
											? t('Langes Drücken öffnet die Seite')
											: t('Öffnet die Seite')}
										<select
											value={tile.pageId ?? ''}
											onChange={e => patchTile({ pageId: e.target.value || undefined })}
										>
											<option value="">
												{tile.type === 'page' ? t('Bitte wählen') : t('keine (nur umschalten)')}
											</option>
											{linkable(tile.type).map(page => (
												<option
													key={page.id}
													value={page.id}
												>
													{tile.type === 'page'
														? `${page.name} (${pageTypeLabel(page.type)})`
														: page.name}
												</option>
											))}
										</select>
										{tile.type === 'page' && !tile.pageId && (
											<small className="ns-warn">
												{t('⚠ Noch keine Seite gewählt: Antippen macht nichts.')}
											</small>
										)}
										{tile.type === 'page' && tile.pageId && !target && (
											<small className="ns-warn">
												{t('⚠ Diese Seite gibt es nicht mehr. Bitte eine andere wählen.')}
											</small>
										)}
										{tile.type === 'page' && target && pageNeedsPin(target) && (
											<small>
												{t(
													'Am Panel kommt zuerst die PIN-Eingabe. Der Status steht trotzdem auf der Kachel.',
												)}
											</small>
										)}
										{linkable(tile.type).length === 0 && (
											<small>{t('Noch keine passende Seite angelegt (unter Seiten).')}</small>
										)}
									</label>
									{props.onOpenPage && linkable(tile.type).some(page => page.id === tile.pageId) && (
										<button
											type="button"
											className="ns-btn primary"
											style={{ justifySelf: 'start', alignSelf: 'flex-start' }}
											onClick={() => props.onOpenPage?.(tile.pageId!)}
										>
											{t('Seite bearbeiten →')}
										</button>
									)}
								</div>
							)}
							{tile.type === 'button' && robotButtons.length > 0 && (
								<label className="ns-field">
									{t('Vom Saugroboter (optional)')}
									<select
										value={robotButtons.findIndex(
											entry => entry.id === tile.id && entry.value === tile.writeValue,
										)}
										onChange={e => {
											const chosen = robotButtons[Number(e.target.value)];
											if (chosen) {
												patchTile({
													id: chosen.id,
													writeValue: chosen.value,
													name: chosen.name.slice(0, 20),
													icon: chosen.symbol,
												});
											}
										}}
									>
										<option value={-1}>{t('nichts gewählt')}</option>
										{robotButtons.map((entry, i) => (
											<option
												key={i}
												value={i}
											>
												{entry.page}: {entry.name}
											</option>
										))}
									</select>
									<small>{t('Füllt Datenpunkt, Wert, Titel und Symbol aus.')}</small>
								</label>
							)}
							{tile.type === 'page' ? null : MULTI_TILES.includes(tile.type) ? (
								<IdListField
									key={slot}
									label={t('Datenpunkte')}
									values={tile.ids ?? []}
									onChange={ids => patchTile({ ids })}
									onPick={onPick}
								/>
							) : (
								idField(t('Datenpunkt'), tile.id ?? '', id => patchTile({ id }))
							)}
							<TextField
								label={t('Titel (optional)')}
								value={tile.name}
								limit={20}
								hard
								placeholder={(tile.type === 'page' && target?.name) || TILE_LABELS[tile.type]}
								help={tile.type === 'page' ? t('Leer = Name der Seite.') : undefined}
								onChange={name => patchTile({ name: name || undefined })}
							/>
							{(tile.type === 'value' || tile.type === 'switch' || tile.type === 'button') && (
								<TextField
									label={t('Zweite Zeile (optional)')}
									value={tile.sub}
									limit={28}
									hard
									onChange={sub => patchTile({ sub: sub || undefined })}
								/>
							)}
							{tile.type === 'value' && (
								<>
									<TextField
										label={t('Einheit')}
										value={tile.unit}
										limit={6}
										hard
										placeholder={t('W, kW, kWh, %')}
										help={t('W wird ab 1000 automatisch zu kW.')}
										onChange={unit => patchTile({ unit: unit || undefined })}
									/>
									<label className="ns-field">
										{t('Nachkommastellen')}
										<select
											value={tile.decimals ?? ''}
											onChange={e =>
												patchTile({
													decimals:
														e.target.value === '' ? undefined : Number(e.target.value),
												})
											}
										>
											<option value="">{t('automatisch')}</option>
											{[0, 1, 2, 3].map(n => (
												<option
													key={n}
													value={n}
												>
													{n}
												</option>
											))}
										</select>
									</label>
								</>
							)}
							{tile.type === 'button' && (
								<TextField
									label={t('Geschriebener Wert (optional)')}
									value={tile.writeValue}
									limit={100}
									hard
									placeholder="true"
									help={t('Leer = true. Auch Zahl oder Text, z. B. ein Radiosender.')}
									onChange={value => patchTile({ writeValue: value || undefined })}
								/>
							)}
							{tile.type === 'socket' &&
								idField(t('Leistung in Watt (optional)'), tile.powerId ?? '', id =>
									patchTile({ powerId: id || undefined }),
								)}
							{tile.type === 'light' && (
								<>
									<p className="ns-hint">
										{t('Mit einem dieser Datenpunkte öffnet langes Drücken die Licht-Details.')}
									</p>
									{idField(t('Helligkeit (optional)'), tile.dimId ?? '', id =>
										patchTile({ dimId: id || undefined }),
									)}
									{number('dimMax', t('Helligkeit: Wert für 100 %'), '100')}
									{idField(t('Farbtemperatur (optional)'), tile.ctId ?? '', id =>
										patchTile({ ctId: id || undefined }),
									)}
									{number('ctMin', t('Farbtemperatur warm'), '0')}
									{number('ctMax', t('Farbtemperatur kalt'), '100')}
									{idField(t('Farbe (optional)'), tile.colorId ?? '', id =>
										patchTile({ colorId: id || undefined }),
									)}
									<label className="ns-field">
										{t('Farbe als')}
										<select
											value={tile.colorMode ?? 'hue'}
											onChange={e =>
												patchTile({ colorMode: e.target.value as RoomTileConfig['colorMode'] })
											}
										>
											<option value="hue">{t('Farbton 0 bis 360')}</option>
											<option value="rgb">#rrggbb</option>
										</select>
									</label>
								</>
							)}
							{tile.type === 'shutter' && (
								<>
									{idField(t('Position setzen (optional)'), tile.setId ?? '', id =>
										patchTile({ setId: id || undefined }),
									)}
									{idField(t('Stopp (optional)'), tile.stopId ?? '', id =>
										patchTile({ stopId: id || undefined }),
									)}
									{idField(t('Lamellen 0 bis 100 (optional)'), tile.tiltId ?? '', id =>
										patchTile({ tiltId: id || undefined }),
									)}
								</>
							)}
							{tile.type === 'fan' && (
								<>
									{idField(t('Stufe (optional)'), tile.speedId ?? '', id =>
										patchTile({ speedId: id || undefined }),
									)}
									{number('speeds', t('Anzahl Stufen (bis 5)'), '3')}
									<label className="ns-field">
										{t('Stufe zählt')}
										<select
											value={tile.speedPercent ? 'percent' : 'steps'}
											onChange={e =>
												patchTile({ speedPercent: e.target.value === 'percent' || undefined })
											}
										>
											<option value="steps">1, 2, 3 …</option>
											<option value="percent">{t('0 bis 100 %')}</option>
										</select>
									</label>
								</>
							)}
							{tile.type === 'select' && (
								<label className="ns-field">
									{t('Auswahl (bis 8, eine pro Zeile: wert=Text)')}
									<textarea
										rows={5}
										value={(tile.options ?? [])
											.map(option => `${option.value}=${option.label}`)
											.join('\n')}
										onChange={e => {
											const options = e.target.value
												.split('\n')
												.filter(line => line !== '')
												.map(line => {
													const [value, ...label] = line.split('=');
													return { value, label: label.join('=') || value };
												});
											patchTile({ options: options.length > 0 ? options : undefined });
										}}
									/>
									<small>{t('Leer = die Werte aus dem Datenpunkt (common.states).')}</small>
								</label>
							)}
							{tile.type === 'timer' && number('minutes', t('Startwert in Minuten'), '10')}
							{tile.type === 'lock' && (
								<>
									{idField(t('Türöffner (optional)'), tile.openId ?? '', id =>
										patchTile({ openId: id || undefined }),
									)}
									<label className="ns-field">
										{t('Aufschließen')}
										<select
											value={tile.pin ? 'pin' : 'free'}
											onChange={e => patchTile({ pin: e.target.value === 'pin' || undefined })}
										>
											<option value="free">{t('ohne PIN')}</option>
											<option value="pin">{t('mit PIN')}</option>
										</select>
										{tile.pin && !props.hasPin && (
											<small className="ns-warn">
												{t(
													'⚠ Noch keine PIN gesetzt: Am Panel lässt sich nicht aufschließen. Die PIN steht unter Anzeige.',
												)}
											</small>
										)}
									</label>
								</>
							)}
							<SymbolPicker
								label={t('Symbol (optional)')}
								value={tile.icon}
								none={tile.type === 'page' ? t('wie die Seite') : t('keins')}
								onChange={name => patchTile({ icon: name, iconOn: name ? tile.iconOn : undefined })}
							/>
							{tile.icon && tile.type !== 'page' && (
								<SymbolPicker
									label={t('Symbol, solange es an ist (optional)')}
									value={tile.iconOn}
									none={t('wie oben')}
									onChange={name => patchTile({ iconOn: name })}
								/>
							)}
							{pageCount > 1 && (
								<label className="ns-field">
									{t('Auf Seite')}
									<select
										value={pageIndex}
										onChange={e => {
											const free = freeOn(Number(e.target.value));
											if (free !== undefined) {
												setAdded(pageCount);
												moveTo(free);
											}
										}}
									>
										{Array.from({ length: pageCount }, (_, i) => {
											const full = i !== pageIndex && freeOn(i) === undefined;
											return (
												<option
													key={i}
													value={i}
													disabled={full}
												>
													{t('Seite %s', i + 1)}
													{full ? ` (${t('Voll')})` : ''}
												</option>
											);
										})}
									</select>
								</label>
							)}
							<div className="ns-field">
								{t('Position')}
								<div className="ns-chips">
									<button
										type="button"
										className="ns-btn icon"
										title={t('Nach links')}
										disabled={column === 0}
										onClick={() => moveTo(slot - 1)}
									>
										◀
									</button>
									<button
										type="button"
										className="ns-btn icon"
										title={t('Nach oben')}
										disabled={!lowerRow}
										onClick={() => moveTo(slot - 3)}
									>
										▲
									</button>
									<button
										type="button"
										className="ns-btn icon"
										title={t('Nach unten')}
										disabled={lowerRow}
										onClick={() => moveTo(slot + 3)}
									>
										▼
									</button>
									<button
										type="button"
										className="ns-btn icon"
										title={t('Nach rechts')}
										disabled={column === 2}
										onClick={() => moveTo(slot + 1)}
									>
										▶
									</button>
									<button
										type="button"
										className="ns-btn danger"
										onClick={() => {
											const remove = (): void =>
												setTiles(tiles.filter(entry => entry.slot !== slot));
											if (tileHasSettings(tile)) {
												confirm({
													title: t('Kachel auf Platz %s löschen?', slot - first + 1),
													text: t('Ihre Einstellungen gehen verloren.'),
													ok: t('Löschen'),
													run: remove,
												});
											} else {
												remove();
											}
										}}
									>
										{t('Kachel löschen')}
									</button>
								</div>
							</div>
						</>
					) : (
						<>
							<p className="ns-hint">
								{t('Platz')} {slot - first + 1} {t('ist leer.')} {t('Welche Kachel soll hier hin?')}
							</p>
							<div className="ns-chips">
								{TILE_TYPES.map(type => (
									<button
										key={type}
										type="button"
										className="ns-btn"
										title={HINTS[type]}
										onClick={() => setTiles([...tiles, { type, slot, ...emptyIds(type) }])}
									>
										{TILE_LABELS[type]}
									</button>
								))}
							</div>
						</>
					)}
				</div>
				{props.extra && <div className="ns-props">{props.extra(idField)}</div>}
			</div>
			{confirmDialog}
		</div>
	);
}
