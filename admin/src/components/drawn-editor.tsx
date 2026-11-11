import React, { useState } from 'react';
import { ALARM_MODES, buildAlarmPage } from '../../../src/lib/alarmpage';
import { buildChartPage, type ChartPoint } from '../../../src/lib/chartpage';
import { buildClimatePage, MAX_CLIMATE_MODES, MAX_ZONES } from '../../../src/lib/climatepage';
import { themeOf, type DrawnPage, type StateValue } from '../../../src/lib/draw';
import type {
	AlarmConfig,
	AlarmMode,
	ChartConfig,
	ClimateMode,
	ClimateZone,
	PageConfig,
	ScheduleItem,
} from '../../../src/lib/pages';
import { buildSchedulePage } from '../../../src/lib/schedulepage';
import DrawnPreview from './drawn-preview';
import { useConfirm } from './confirm';
import EditorHeader from './editor-header';
import IdField from './id-field';
import NumberField from './number-field';
import PreviewFrame from './preview-frame';
import Switch from './switch';
import TextField from './text-field';
import Empty from './empty';
import { t } from '../../../src/lib/i18n';

interface Props {
	page: PageConfig;
	accent: string;
	/** a PIN is set, without one protected actions stay locked */
	hasPin: boolean;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}

/** a day of hourly values for the preview */
const SAMPLE_POINTS: ChartPoint[] = Array.from({ length: 24 }, (_, hour) => ({
	label: `${String(hour).padStart(2, '0')}h`,
	value: Math.round((1.4 + Math.sin(hour / 3.8 - 1.6)) * 10) / 10,
}));
const DAY_NAMES = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function ClimateFields(props: Props): React.JSX.Element {
	const { page, onPatch, onPick } = props;
	const zones = page.climate?.zones ?? [];
	const [selected, setSelected] = useState(0);
	const [confirm, confirmDialog] = useConfirm();
	const zone: ClimateZone | undefined = zones[selected];
	const setZones = (next: ClimateZone[]): void => onPatch({ climate: { zones: next } });
	const patch = (changes: Partial<ClimateZone>): void =>
		setZones(zones.map((entry, i) => (i === selected ? { ...entry, ...changes } : entry)));
	const setModes = (modes: ClimateMode[]): void => patch({ modes });
	const number = (key: 'min' | 'max' | 'step', label: string, placeholder: string): React.JSX.Element => (
		<label className="ns-field">
			{label}
			<NumberField
				value={zone?.[key]}
				min={key === 'step' ? 0.01 : undefined}
				optional
				placeholder={placeholder}
				onCommit={value => patch({ [key]: value })}
			/>
		</label>
	);
	return (
		<>
			<h3>
				{t('Heizkreise (')}
				{zones.length})
			</h3>
			<div className="ns-list">
				{zones.map((entry, i) => (
					<button
						key={i}
						type="button"
						className={i === selected ? 'on' : ''}
						onClick={() => setSelected(i)}
					>
						{entry.name || '—'}
					</button>
				))}
			</div>
			{zones.length === 0 ? (
				<Empty
					text={t(
						'Noch kein Heizkreis. Ein Heizkreis zeigt Ist- und Solltemperatur und lässt das Soll am Panel ändern.',
					)}
					action={t('＋ Erster Heizkreis')}
					onAction={() => {
						setZones([{ name: t('KREIS 1') }]);
						setSelected(0);
					}}
				/>
			) : (
				<button
					type="button"
					className="ns-btn"
					disabled={zones.length >= MAX_ZONES}
					onClick={() => {
						setZones([...zones, { name: `KREIS ${zones.length + 1}` }]);
						setSelected(zones.length);
					}}
				>
					{t('＋ Heizkreis')}
				</button>
			)}
			{zone && (
				<>
					<div className="ns-props-head">
						<h3>{zone.name || '—'}</h3>
						<div className="ns-actions">
							<button
								type="button"
								className="ns-btn danger"
								onClick={() =>
									confirm({
										title: t('Heizkreis „%s“ löschen?', zone.name || t('ohne Name')),
										text: t('Seine Datenpunkte gehen verloren.'),
										ok: t('Löschen'),
										run: () => {
											setZones(zones.filter((_, i) => i !== selected));
											setSelected(Math.max(0, selected - 1));
										},
									})
								}
							>
								{t('Heizkreis löschen')}
							</button>
						</div>
					</div>
					<div className="ns-fields">
						<TextField
							label={t('Name')}
							value={zone.name}
							limit={14}
							hard
							onChange={name => patch({ name })}
						/>
						<IdField
							label={t('Isttemperatur')}
							value={zone.tempId}
							onChange={id => patch({ tempId: id })}
							onPick={onPick}
						/>
						<IdField
							label={t('Solltemperatur')}
							value={zone.setId}
							onChange={id => patch({ setId: id })}
							onPick={onPick}
						/>
						<IdField
							label={t('Luftfeuchte (optional)')}
							value={zone.humId}
							onChange={id => patch({ humId: id })}
							onPick={onPick}
						/>
						<IdField
							label={t('Heizt gerade (optional)')}
							value={zone.heatingId}
							onChange={id => patch({ heatingId: id })}
							onPick={onPick}
							help={t('true oder Ventil über 0')}
						/>
						<IdField
							label={t('Betriebsart (optional)')}
							value={zone.modeId}
							onChange={id => patch({ modeId: id })}
							onPick={onPick}
						/>
						{number('min', t('Soll von'), '5')}
						{number('max', t('Soll bis'), '30')}
						{number('step', t('Schrittweite'), '0,5')}
					</div>
					{zone.modeId && (
						<>
							<h3>
								{t('Betriebsarten (bis')} {MAX_CLIMATE_MODES})
							</h3>
							{(zone.modes ?? []).map((mode, i) => (
								<div
									key={i}
									className="ns-fields"
								>
									<TextField
										label={t('Text')}
										value={mode.label}
										limit={10}
										hard
										onChange={label =>
											setModes(
												(zone.modes ?? []).map((old, j) => (j === i ? { ...old, label } : old)),
											)
										}
									/>
									<div className="ns-field">
										{t('Wert im Datenpunkt')}
										<div className="ns-pick">
											<input
												aria-label={t('Wert im Datenpunkt: %s', mode.label || i + 1)}
												value={mode.value}
												onChange={e =>
													setModes(
														(zone.modes ?? []).map((old, j) =>
															j === i ? { ...old, value: e.target.value } : old,
														),
													)
												}
											/>
											<button
												type="button"
												className="ns-btn"
												title={t('Löschen')}
												aria-label={t(
													'Betriebsart %s löschen',
													mode.label || mode.value || i + 1,
												)}
												onClick={() => {
													const remove = (): void =>
														setModes((zone.modes ?? []).filter((_, j) => j !== i));
													if (mode.label || mode.value) {
														confirm({
															title: t('Betriebsart löschen?'),
															text: t(
																'„%s“ steht auf dem Panel dann nicht mehr zur Wahl.',
																mode.label || mode.value,
															),
															ok: t('Löschen'),
															run: remove,
														});
													} else {
														remove();
													}
												}}
											>
												✕
											</button>
										</div>
									</div>
								</div>
							))}
							<button
								type="button"
								className="ns-btn"
								disabled={(zone.modes ?? []).length >= MAX_CLIMATE_MODES}
								onClick={() => setModes([...(zone.modes ?? []), { label: '', value: '' }])}
							>
								{t('＋ Betriebsart')}
							</button>
						</>
					)}
				</>
			)}
			{confirmDialog}
		</>
	);
}

function AlarmFields(props: Props): React.JSX.Element {
	const { page, hasPin, onPatch, onPick } = props;
	const config: AlarmConfig = page.alarm ?? {};
	const patch = (changes: Partial<AlarmConfig>): void => onPatch({ alarm: { ...config, ...changes } });
	const setValue = (mode: AlarmMode, value: string): void =>
		patch({ values: { ...config.values, [mode]: value || undefined } });
	return (
		<>
			<h3>{t('Alarmanlage')}</h3>
			<div className="ns-fields">
				<IdField
					label={t('Betriebsart')}
					value={config.modeId}
					onChange={id => patch({ modeId: id })}
					onPick={onPick}
					help={t('Wird gelesen und geschrieben')}
				/>
				<IdField
					label={t('Alarm ausgelöst (optional)')}
					value={config.triggeredId}
					onChange={id => patch({ triggeredId: id })}
					onPick={onPick}
					help={t('true öffnet die Seite und piept, auch nachts')}
				/>
			</div>
			<h3>{t('Werte im Datenpunkt')}</h3>
			<div className="ns-fields">
				{ALARM_MODES.map(({ mode, label }) => (
					<label
						key={mode}
						className="ns-field"
					>
						{label}
						<input
							value={config.values?.[mode] ?? ''}
							placeholder={mode}
							onChange={e => setValue(mode, e.target.value)}
						/>
					</label>
				))}
			</div>
			<Switch
				label={t('Scharfschalten nur mit PIN')}
				help={t('Unscharf schalten verlangt immer die PIN. Sie steht unter Anzeige.')}
				on={!!config.pinToArm}
				onChange={on => patch({ pinToArm: on })}
			/>
			{!hasPin && (
				<p className="ns-warn">
					{t(
						'⚠ Noch keine PIN gesetzt: Am Panel lässt sich die Anlage nicht unscharf schalten. Die PIN steht unter Anzeige.',
					)}
				</p>
			)}
		</>
	);
}

function ChartFields(props: Props): React.JSX.Element {
	const { page, onPatch, onPick } = props;
	const config: ChartConfig = page.chart ?? {};
	const patch = (changes: Partial<ChartConfig>): void => onPatch({ chart: { ...config, ...changes } });
	return (
		<>
			<h3>{t('Daten')}</h3>
			<div className="ns-fields">
				<IdField
					label={t('Datenpunkt mit Verlauf')}
					value={config.id}
					onChange={id => patch({ id })}
					onPick={onPick}
					help={t('Muss im History-Adapter aufgezeichnet werden')}
				/>
				<label className="ns-field">
					{t('History-Instanz')}
					<input
						value={config.history ?? ''}
						placeholder="history.0"
						onChange={e => patch({ history: e.target.value || undefined })}
					/>
					<small>{t('Auch influxdb.0 oder sql.0')}</small>
				</label>
				<IdField
					label={t('Oder JSON-Datenpunkt')}
					value={config.jsonId}
					onChange={id => patch({ jsonId: id || undefined })}
					onPick={onPick}
					help={t('Zahlen oder [["08h", 1.2], ...]; hat Vorrang vor dem Verlauf')}
				/>
			</div>
			<h3>{t('Anzeige')}</h3>
			<div className="ns-fields">
				<label className="ns-field">
					{t('Art')}
					<select
						value={config.kind ?? 'bars'}
						onChange={e => patch({ kind: e.target.value as ChartConfig['kind'] })}
					>
						<option value="bars">{t('Säulen')}</option>
						<option value="line">{t('Linie')}</option>
					</select>
				</label>
				<TextField
					label={t('Einheit')}
					value={config.unit}
					limit={6}
					hard
					placeholder="kWh"
					onChange={unit => patch({ unit: unit || undefined })}
				/>
				<label className="ns-field">
					{t('Nachkommastellen')}
					<select
						value={config.decimals ?? ''}
						onChange={e => patch({ decimals: e.target.value === '' ? undefined : Number(e.target.value) })}
					>
						<option value="">{t('automatisch')}</option>
						{[0, 1, 2].map(n => (
							<option
								key={n}
								value={n}
							>
								{n}
							</option>
						))}
					</select>
				</label>
			</div>
		</>
	);
}

function ScheduleFields(props: Props): React.JSX.Element {
	const { page, onPatch, onPick } = props;
	const items = page.schedule?.items ?? [];
	const setItems = (next: ScheduleItem[]): void => onPatch({ schedule: { items: next } });
	const patch = (index: number, changes: Partial<ScheduleItem>): void =>
		setItems(items.map((item, i) => (i === index ? { ...item, ...changes } : item)));
	const [confirm, confirmDialog] = useConfirm();
	return (
		<>
			<h3>
				{t('Schaltzeiten (')}
				{items.length})
			</h3>
			<p className="ns-hint">
				{t(
					'Der Adapter führt sie selbst aus. Zeit, Tage und An/Aus lassen sich auch auf dem Panel ändern, das hat dann Vorrang vor diesen Werten.',
				)}
			</p>
			{items.map((item, i) => (
				<div
					key={i}
					className="ns-sub"
				>
					<div className="ns-fields four">
						<TextField
							label={t('Name')}
							value={item.name}
							limit={20}
							hard
							onChange={name => patch(i, { name })}
						/>
						<label className="ns-field">
							{t('Uhrzeit')}
							<input
								type="time"
								value={item.time}
								onChange={e => patch(i, { time: e.target.value })}
							/>
						</label>
						<IdField
							label={t('Datenpunkt')}
							value={item.id}
							onChange={id => patch(i, { id })}
							onPick={onPick}
						/>
						<label className="ns-field">
							{t('Wert')}
							<input
								value={item.value ?? ''}
								placeholder="true"
								onChange={e => patch(i, { value: e.target.value })}
							/>
						</label>
					</div>
					<div className="ns-chips">
						{DAY_NAMES.map((name, day) => {
							const days = item.days ?? [];
							const on = days.length === 0 || days.includes(day);
							return (
								<button
									key={name}
									type="button"
									className={`ns-btn${on ? ' on' : ''}`}
									onClick={() => {
										const list = days.length === 0 ? DAY_NAMES.map((_, n) => n) : days;
										const next = on ? list.filter(entry => entry !== day) : [...list, day];
										if (next.length > 0) {
											patch(i, { days: [...next].sort() });
										}
									}}
								>
									{t(name)}
								</button>
							);
						})}
						<button
							type="button"
							className="ns-btn danger"
							onClick={() =>
								confirm({
									title: t('Schaltzeit „%s“ löschen?', item.name || t('ohne Name')),
									text: t('Sie läuft dann nicht mehr.'),
									ok: t('Löschen'),
									run: () => setItems(items.filter((_, j) => j !== i)),
								})
							}
						>
							{t('Schaltzeit löschen')}
						</button>
					</div>
				</div>
			))}
			{items.length === 0 ? (
				<Empty
					text={t(
						'Noch keine Schaltzeit. Eine Schaltzeit setzt zur Uhrzeit an den gewählten Tagen einen Datenpunkt, etwa die Kaffeemaschine um 6:30.',
					)}
					action={t('＋ Erste Schaltzeit')}
					onAction={() => setItems([{ name: t('Zeit 1'), time: '07:00', id: '', value: 'true' }])}
				/>
			) : (
				<button
					type="button"
					className="ns-btn"
					onClick={() =>
						setItems([
							...items,
							{ name: t('Zeit %s', items.length + 1), time: '07:00', id: '', value: 'true' },
						])
					}
				>
					{t('＋ Schaltzeit')}
				</button>
			)}
			{confirmDialog}
		</>
	);
}

/**
 * The page with sample values.
 *
 * @param page settings of the page
 * @param accent accent color
 */
function shownPage(page: PageConfig, accent: string): DrawnPage {
	const theme = themeOf(accent);
	if (page.type === 'alarm') {
		return buildAlarmPage(theme, page.name, page.alarm, id => (id === page.alarm?.modeId ? 'home' : false));
	}
	if (page.type === 'chart') {
		return buildChartPage(theme, page.name, page.chart, SAMPLE_POINTS, 0);
	}
	if (page.type === 'schedule') {
		return buildSchedulePage(theme, page.name, page.schedule?.items ?? [], 0);
	}
	const zone = page.climate?.zones?.[0];
	const samples: Record<string, StateValue> = {
		[zone?.tempId ?? '']: 21.5,
		[zone?.setId ?? '']: 22,
		[zone?.humId ?? '']: 48,
		[zone?.heatingId ?? '']: true,
		[zone?.modeId ?? '']: zone?.modes?.[0]?.value ?? '',
	};
	return buildClimatePage(theme, page.name, page.climate, 0, id => samples[id]);
}

/**
 * Settings of the thermostat, alarm, chart and schedule pages below their preview.
 *
 * @param props page and change handlers
 */
export default function DrawnEditor(props: Props): React.JSX.Element {
	const { page, accent, onBack } = props;
	return (
		<div>
			<EditorHeader
				title={t('Seite: %s', page.name)}
				onBack={onBack}
			/>
			<div className="ns-editor">
				<div>
					<PreviewFrame>
						<DrawnPreview page={shownPage(page, accent)} />
					</PreviewFrame>
					<p className="ns-hint">{t('Vorschau des Panels, vergrößert, mit Beispielwerten.')}</p>
				</div>
				<div className="ns-props">
					{page.type === 'climate' && <ClimateFields {...props} />}
					{page.type === 'alarm' && <AlarmFields {...props} />}
					{page.type === 'chart' && <ChartFields {...props} />}
					{page.type === 'schedule' && <ScheduleFields {...props} />}
				</div>
			</div>
		</div>
	);
}
