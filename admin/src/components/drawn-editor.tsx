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

/**
 * Field with the datapoint dialog.
 *
 * @param props
 * @param props.label text
 * @param props.value datapoint
 * @param props.onChange handler
 * @param props.onPick opens the dialog
 * @param props.help optional small text
 */
function IdField(props: {
	label: string;
	value: string | undefined;
	onChange: (id: string) => void;
	onPick: Props['onPick'];
	help?: string;
}): React.JSX.Element {
	const value = props.value ?? '';
	return (
		<div className="ns-field">
			{props.label}
			<div className="ns-pick">
				<input
					value={value}
					placeholder="kein Datenpunkt"
					onChange={e => props.onChange(e.target.value)}
				/>
				<button
					type="button"
					onClick={() => props.onPick(value, props.onChange)}
				>
					…
				</button>
			</div>
			{props.help && <small>{props.help}</small>}
		</div>
	);
}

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
			<input
				type="number"
				step="any"
				value={zone?.[key] ?? ''}
				placeholder={placeholder}
				onChange={e => patch({ [key]: e.target.value === '' ? undefined : Number(e.target.value) })}
			/>
		</label>
	);
	return (
		<>
			<h3>Heizkreise ({zones.length})</h3>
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
			<button
				type="button"
				className="ns-btn"
				disabled={zones.length >= MAX_ZONES}
				onClick={() => {
					setZones([...zones, { name: `KREIS ${zones.length + 1}` }]);
					setSelected(zones.length);
				}}
			>
				＋ Heizkreis
			</button>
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
										title: `Heizkreis „${zone.name || 'ohne Name'}“ entfernen?`,
										text: 'Seine Datenpunkte gehen verloren.',
										ok: 'Entfernen',
										run: () => {
											setZones(zones.filter((_, i) => i !== selected));
											setSelected(Math.max(0, selected - 1));
										},
									})
								}
							>
								Entfernen
							</button>
						</div>
					</div>
					<div className="ns-fields">
						<label className="ns-field">
							Name
							<input
								value={zone.name}
								maxLength={14}
								onChange={e => patch({ name: e.target.value })}
							/>
						</label>
						<IdField
							label="Isttemperatur"
							value={zone.tempId}
							onChange={id => patch({ tempId: id })}
							onPick={onPick}
						/>
						<IdField
							label="Solltemperatur"
							value={zone.setId}
							onChange={id => patch({ setId: id })}
							onPick={onPick}
						/>
						<IdField
							label="Luftfeuchte (optional)"
							value={zone.humId}
							onChange={id => patch({ humId: id })}
							onPick={onPick}
						/>
						<IdField
							label="Heizt gerade (optional)"
							value={zone.heatingId}
							onChange={id => patch({ heatingId: id })}
							onPick={onPick}
							help="true oder Ventil über 0"
						/>
						<IdField
							label="Betriebsart (optional)"
							value={zone.modeId}
							onChange={id => patch({ modeId: id })}
							onPick={onPick}
						/>
						{number('min', 'Soll von', '5')}
						{number('max', 'Soll bis', '30')}
						{number('step', 'Schrittweite', '0,5')}
					</div>
					{zone.modeId && (
						<>
							<h3>Betriebsarten (bis {MAX_CLIMATE_MODES})</h3>
							{(zone.modes ?? []).map((mode, i) => (
								<div
									key={i}
									className="ns-fields"
								>
									<label className="ns-field">
										Text
										<input
											value={mode.label}
											maxLength={10}
											onChange={e =>
												setModes(
													(zone.modes ?? []).map((old, j) =>
														j === i ? { ...old, label: e.target.value } : old,
													),
												)
											}
										/>
									</label>
									<div className="ns-field">
										Wert im Datenpunkt
										<div className="ns-pick">
											<input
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
												title="Entfernen"
												onClick={() => {
													const remove = (): void =>
														setModes((zone.modes ?? []).filter((_, j) => j !== i));
													if (mode.label || mode.value) {
														confirm({
															title: 'Betriebsart entfernen?',
															text: `„${mode.label || mode.value}“ steht auf dem Panel dann nicht mehr zur Wahl.`,
															ok: 'Entfernen',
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
								＋ Betriebsart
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
			<h3>Alarmanlage</h3>
			<div className="ns-fields">
				<IdField
					label="Betriebsart"
					value={config.modeId}
					onChange={id => patch({ modeId: id })}
					onPick={onPick}
					help="Wird gelesen und geschrieben"
				/>
				<IdField
					label="Alarm ausgelöst (optional)"
					value={config.triggeredId}
					onChange={id => patch({ triggeredId: id })}
					onPick={onPick}
					help="true öffnet die Seite und piept, auch nachts"
				/>
			</div>
			<h3>Werte im Datenpunkt</h3>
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
			<div className="ns-switchrow">
				<span>
					Scharfschalten nur mit PIN
					<small>Unscharf schalten verlangt immer die PIN. Sie steht unter Anzeige.</small>
				</span>
				<button
					type="button"
					role="switch"
					aria-checked={!!config.pinToArm}
					aria-label="Scharfschalten nur mit PIN"
					className={`ns-switch${config.pinToArm ? ' on' : ''}`}
					onClick={() => patch({ pinToArm: !config.pinToArm })}
				>
					<span />
				</button>
			</div>
			{!hasPin && (
				<p className="ns-warn">
					⚠ Noch keine PIN gesetzt: Am Panel lässt sich die Anlage nicht unscharf schalten. Die PIN steht
					unter Anzeige.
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
			<h3>Daten</h3>
			<div className="ns-fields">
				<IdField
					label="Datenpunkt mit Verlauf"
					value={config.id}
					onChange={id => patch({ id })}
					onPick={onPick}
					help="Muss im History-Adapter aufgezeichnet werden"
				/>
				<label className="ns-field">
					History-Instanz
					<input
						value={config.history ?? ''}
						placeholder="history.0"
						onChange={e => patch({ history: e.target.value || undefined })}
					/>
					<small>Auch influxdb.0 oder sql.0</small>
				</label>
				<IdField
					label="Oder JSON-Datenpunkt"
					value={config.jsonId}
					onChange={id => patch({ jsonId: id || undefined })}
					onPick={onPick}
					help='Zahlen oder [["08h", 1.2], ...]; hat Vorrang vor dem Verlauf'
				/>
			</div>
			<h3>Anzeige</h3>
			<div className="ns-fields">
				<label className="ns-field">
					Art
					<select
						value={config.kind ?? 'bars'}
						onChange={e => patch({ kind: e.target.value as ChartConfig['kind'] })}
					>
						<option value="bars">Säulen</option>
						<option value="line">Linie</option>
					</select>
				</label>
				<label className="ns-field">
					Einheit
					<input
						value={config.unit ?? ''}
						maxLength={6}
						placeholder="kWh"
						onChange={e => patch({ unit: e.target.value || undefined })}
					/>
				</label>
				<label className="ns-field">
					Nachkommastellen
					<select
						value={config.decimals ?? ''}
						onChange={e => patch({ decimals: e.target.value === '' ? undefined : Number(e.target.value) })}
					>
						<option value="">automatisch</option>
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
			<h3>Schaltzeiten ({items.length})</h3>
			<p className="ns-hint">
				Der Adapter führt sie selbst aus. Zeit, Tage und An/Aus lassen sich auch auf dem Panel ändern, das hat
				dann Vorrang vor diesen Werten.
			</p>
			{items.map((item, i) => (
				<React.Fragment key={i}>
					<div className="ns-fields">
						<label className="ns-field">
							Name
							<input
								value={item.name}
								maxLength={20}
								onChange={e => patch(i, { name: e.target.value })}
							/>
						</label>
						<label className="ns-field">
							Uhrzeit
							<input
								type="time"
								value={item.time}
								onChange={e => patch(i, { time: e.target.value })}
							/>
						</label>
						<IdField
							label="Datenpunkt"
							value={item.id}
							onChange={id => patch(i, { id })}
							onPick={onPick}
						/>
						<label className="ns-field">
							Wert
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
									{name}
								</button>
							);
						})}
						<button
							type="button"
							className="ns-btn danger"
							onClick={() =>
								confirm({
									title: `Schaltzeit „${item.name || 'ohne Name'}“ entfernen?`,
									text: 'Sie läuft dann nicht mehr.',
									ok: 'Entfernen',
									run: () => setItems(items.filter((_, j) => j !== i)),
								})
							}
						>
							Entfernen
						</button>
					</div>
				</React.Fragment>
			))}
			<button
				type="button"
				className="ns-btn"
				onClick={() =>
					setItems([...items, { name: `Zeit ${items.length + 1}`, time: '07:00', id: '', value: 'true' }])
				}
			>
				＋ Schaltzeit
			</button>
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
			<div className="ns-toolbar">
				<button
					type="button"
					className="ns-btn"
					onClick={onBack}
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
						<DrawnPreview page={shownPage(page, accent)} />
					</div>
					<p className="ns-hint">Vorschau in Originalgröße mit Beispielwerten.</p>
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
