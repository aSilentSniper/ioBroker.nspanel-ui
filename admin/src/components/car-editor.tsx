import React, { useEffect, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import {
	buildCarClimate,
	buildCarPage,
	CAR_COLORS,
	CAR_VALUES,
	carBase,
	carModelName,
	carSlots,
	hasCarClimate,
	isByd,
	newCarMemory,
} from '../../../src/lib/carpage';
import { themeOf } from '../../../src/lib/draw';
import {
	CAR_SLOTS,
	type CarColor,
	type CarConfig,
	type CarSlot,
	type CarValueConfig,
	type PageConfig,
} from '../../../src/lib/pages';
import { HMI_CENTERED } from '../../../src/lib/protocol';
import { useConfirm } from './confirm';
import DrawnPreview from './drawn-preview';
import EditorHeader from './editor-header';
import IdField from './id-field';
import { useLive } from './live';
import NumberField from './number-field';
import PreviewFrame from './preview-frame';
import Switch from './switch';
import TextField from './text-field';
import { t } from '../../../src/lib/i18n';

interface Props {
	page: PageConfig;
	accent: string;
	/** a PIN is set, without one the car stays locked */
	hasPin: boolean;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
	socket: Connection;
}

type FieldProps = Pick<Props, 'onPick'> & {
	config: CarConfig;
	patch: (changes: Partial<CarConfig>) => void;
};

function OwnFields({ config, patch, onPick }: FieldProps): React.JSX.Element {
	const [confirm, confirmDialog] = useConfirm();
	const values = config.values ?? [];
	const setValues = (next: CarValueConfig[]): void => patch({ values: next });
	const patchValue = (index: number, changes: Partial<CarValueConfig>): void =>
		setValues(values.map((value, i) => (i === index ? { ...value, ...changes } : value)));
	return (
		<>
			<h3>{t('Akku')}</h3>
			<div className="ns-fields">
				<IdField
					label={t('Akkustand in %')}
					value={config.levelId}
					onChange={id => patch({ levelId: id || undefined })}
					onPick={onPick}
				/>
				<IdField
					label={t('Reichweite in km (optional)')}
					value={config.rangeId}
					onChange={id => patch({ rangeId: id || undefined })}
					onPick={onPick}
				/>
			</div>
			<h3>{t('Laden')}</h3>
			<div className="ns-fields">
				<IdField
					label={t('Auto lädt (optional)')}
					value={config.chargingId}
					onChange={id => patch({ chargingId: id || undefined })}
					onPick={onPick}
				/>
				{config.chargingId && (
					<TextField
						label={t('Werte für „lädt“ (optional)')}
						value={config.chargingValue}
						limit={60}
						placeholder="true"
						help={t('Mehrere mit Komma trennen.')}
						onChange={value => patch({ chargingValue: value || undefined })}
					/>
				)}
				<IdField
					label={t('Kabel steckt (optional)')}
					value={config.pluggedId}
					onChange={id => patch({ pluggedId: id || undefined })}
					onPick={onPick}
					help={t('true oder eine Zahl über 0 heißt angesteckt.')}
				/>
				<IdField
					label={t('Ladeleistung in W (optional)')}
					value={config.powerId}
					onChange={id => patch({ powerId: id || undefined })}
					onPick={onPick}
				/>
				<IdField
					label={t('Zeit bis voll (optional)')}
					value={config.remainingId}
					onChange={id => patch({ remainingId: id || undefined })}
					onPick={onPick}
				/>
				{config.remainingId && (
					<label className="ns-field">
						{t('Einheit der Zeit')}
						<select
							value={config.remainingUnit ?? 'min'}
							onChange={e => patch({ remainingUnit: e.target.value as CarConfig['remainingUnit'] })}
						>
							<option value="min">{t('Minuten')}</option>
							<option value="h">{t('Stunden')}</option>
						</select>
					</label>
				)}
				<IdField
					label={t('Schloss (optional)')}
					value={config.lockId}
					onChange={id => patch({ lockId: id || undefined })}
					onPick={onPick}
					help={t('true = verriegelt. Steht oben rechts und auf der Kachel.')}
				/>
			</div>
			<h3>
				{t('Werte unter dem Auto')} ({values.length}/{CAR_VALUES})
			</h3>
			{values.map((value, i) => (
				<div
					key={i}
					className="ns-sub"
				>
					<div className="ns-fields">
						<TextField
							label={t('Name')}
							value={value.name}
							limit={12}
							onChange={name => patchValue(i, { name })}
						/>
						<IdField
							label={t('Datenpunkt')}
							value={value.id}
							onChange={id => patchValue(i, { id: id || undefined })}
							onPick={onPick}
						/>
						<TextField
							label={t('Einheit (optional)')}
							value={value.unit}
							limit={6}
							onChange={unit => patchValue(i, { unit: unit || undefined })}
						/>
						<label className="ns-field">
							{t('Nachkommastellen (optional)')}
							<NumberField
								value={value.decimals}
								min={0}
								max={3}
								integer
								optional
								placeholder={t('automatisch')}
								onCommit={decimals => patchValue(i, { decimals })}
							/>
						</label>
						<TextField
							label={t('Text bei true (optional)')}
							value={value.onText}
							limit={9}
							placeholder={t('AN')}
							onChange={text => patchValue(i, { onText: text || undefined })}
						/>
						<TextField
							label={t('Text bei false (optional)')}
							value={value.offText}
							limit={9}
							placeholder={t('AUS')}
							onChange={text => patchValue(i, { offText: text || undefined })}
						/>
						<label className="ns-field">
							{t('Rot anzeigen')}
							<select
								value={value.alert ?? ''}
								onChange={e =>
									patchValue(i, { alert: (e.target.value || undefined) as CarValueConfig['alert'] })
								}
							>
								<option value="">{t('nie')}</option>
								<option value="true">{t('bei true')}</option>
								<option value="false">{t('bei false')}</option>
							</select>
						</label>
					</div>
					<button
						type="button"
						className="ns-btn danger"
						onClick={() =>
							confirm({
								title: t('Wert „%s“ löschen?', value.name || t('ohne Name')),
								text: t('Seine Einstellungen gehen verloren.'),
								ok: t('Löschen'),
								run: () => setValues(values.filter((_, j) => j !== i)),
							})
						}
					>
						{t('Wert löschen')}
					</button>
				</div>
			))}
			{values.length < CAR_VALUES && (
				<button
					type="button"
					className="ns-btn"
					onClick={() => setValues([...values, { name: t('Wert %s', values.length + 1) }])}
				>
					{t('＋ Wert')}
				</button>
			)}
			{confirmDialog}
		</>
	);
}

/** what the places beside the car can show */
function slotLabels(): Record<CarSlot, string> {
	return {
		lock: t('Knopf: Schloss'),
		climate: t('Knopf: Klima an/aus'),
		seat: t('Knopf: Sitz- und Lenkradheizung'),
		battery: t('Knopf: Akku vorwärmen'),
		windows: t('Knopf: Fenster schließen'),
		find: t('Knopf: Auto suchen (blinkt und hupt)'),
		flash: t('Knopf: nur blinken'),
		refresh: t('Knopf: Werte neu laden'),
		inside: t('Wert: Innentemperatur'),
		outside: t('Wert: Außentemperatur'),
		consumption: t('Wert: Verbrauch der letzten 50 km'),
		none: t('leer'),
	};
}

function BydFields(
	props: FieldProps & { socket: Connection; live: ReturnType<typeof useLive>; hasPin: boolean },
): React.JSX.Element {
	const { config, patch, onPick, socket, live, hasPin } = props;
	const [found, setFound] = useState<string[]>([]);
	useEffect(() => {
		let alive = true;
		socket
			.getForeignObjects('*.status.elecPercent', 'state')
			.then(objects => {
				if (alive) {
					setFound(Object.keys(objects ?? {}).map(carBase));
				}
			})
			.catch(() => undefined);
		return () => {
			alive = false;
		};
	}, [socket]);
	const base = config.base ? carBase(config.base) : '';
	const model = carModelName(config, live);
	const slots = carSlots(config, live);
	const labels = slotLabels();
	const colors: Record<CarColor, string> = {
		silver: t('Silber'),
		white: t('Weiß'),
		black: t('Schwarz'),
		blue: t('Blau'),
	};
	return (
		<>
			<h3>{t('Auto')}</h3>
			{found.length > 0 && (
				<label className="ns-field">
					{t('Gefundene Autos')}
					<select
						value={found.includes(base) ? base : ''}
						onChange={e => patch({ base: e.target.value || undefined })}
					>
						<option value="">{t('Bitte wählen')}</option>
						{found.map(id => (
							<option
								key={id}
								value={id}
							>
								{id}
							</option>
						))}
					</select>
				</label>
			)}
			<IdField
				label={t('Ordner des Autos')}
				value={config.base}
				onChange={id => patch({ base: id || undefined })}
				onPick={(current, apply) => onPick(current, id => apply(carBase(id)))}
				help={t(
					'Vom Adapter „byd“. Oder irgendeinen Datenpunkt des Autos wählen, der Rest füllt sich von selbst.',
				)}
				warning={
					base && (live(`${base}.status.elecPercent`) ?? null) === null
						? t('Hier meldet sich kein BYD.')
						: undefined
				}
			/>
			<div className="ns-fields">
				<label className="ns-field">
					{t('Bild')}
					<select
						value={config.model ?? 'auto'}
						onChange={e => patch({ model: e.target.value as CarConfig['model'] })}
					>
						<option value="auto">
							{model ? t('Automatisch (%s)', model) : t('Automatisch nach Modell')}
						</option>
						<option value="sealion7">Sealion 7</option>
						<option value="neutral">{t('Anderer BYD')}</option>
					</select>
				</label>
				<label className="ns-field">
					{t('Wagenfarbe')}
					<select
						value={config.color ?? 'silver'}
						onChange={e => patch({ color: e.target.value as CarColor })}
					>
						{CAR_COLORS.map(color => (
							<option
								key={color}
								value={color}
							>
								{colors[color]}
							</option>
						))}
					</select>
				</label>
			</div>
			<p className="ns-hint">{t('Das Bild braucht die Display-Software (TFT) ab %s.', HMI_CENTERED)}</p>
			<h3>{t('Plätze neben dem Auto')}</h3>
			<div className="ns-fields">
				{slots.map((slot, i) => (
					<label
						key={i}
						className="ns-field"
					>
						{t('Platz %s', i + 1)}
						<select
							value={slot}
							onChange={e =>
								patch({ slots: slots.map((old, j) => (j === i ? (e.target.value as CarSlot) : old)) })
							}
						>
							{CAR_SLOTS.map(key => (
								<option
									key={key}
									value={key}
								>
									{labels[key]}
								</option>
							))}
						</select>
					</label>
				))}
			</div>
			{slots.includes('battery') && (
				<p className="ns-hint">
					{t(
						'Akku vorwärmen kann nicht jedes Modell. Der Sealion 7 nimmt den Befehl nach heutigem Stand nicht an.',
					)}
				</p>
			)}
			<h3>{t('Aufschließen')}</h3>
			<Switch
				label={t('Nur mit PIN')}
				on={config.pin === true}
				onChange={pin => patch({ pin: pin || undefined })}
				help={t('Aus = ein zweiter Tipp innerhalb von 4 Sekunden schließt auf.')}
			/>
			{config.pin && !hasPin && (
				<p className="ns-warn">
					{t(
						'⚠ Noch keine PIN gesetzt: Am Panel lässt sich das Auto nicht aufschließen. Die PIN steht unter Anzeige.',
					)}
				</p>
			)}
			<p className="ns-hint">
				{t(
					'Die Knöpfe gehen über die BYD-Cloud. Dafür muss im Adapter „byd“ die Steuer-PIN aus der BYD-App stehen.',
				)}
			</p>
		</>
	);
}

/**
 * Settings of the car page below its preview.
 *
 * @param props page and change handlers
 */
export default function CarEditor(props: Props): React.JSX.Element {
	const { page, onPatch, onPick } = props;
	const config: CarConfig = page.car ?? {};
	const live = useLive();
	const [climate, setClimate] = useState(false);
	const patch = (changes: Partial<CarConfig>): void => onPatch({ car: { ...config, ...changes } });
	const byd = isByd(config);
	const theme = { ...themeOf(props.accent), centered: true };
	const canClimate = hasCarClimate(config, live);
	return (
		<div>
			<EditorHeader
				title={t('Seite: %s', page.name)}
				onBack={props.onBack}
			>
				<span style={{ flexGrow: 1 }} />
				{canClimate && (
					<button
						type="button"
						className={`ns-btn${climate ? ' on' : ''}`}
						aria-pressed={climate}
						onClick={() => setClimate(!climate)}
					>
						{t('Klima zeigen')}
					</button>
				)}
			</EditorHeader>
			<div className="ns-editor">
				<div>
					<PreviewFrame>
						<DrawnPreview
							page={
								climate && canClimate
									? buildCarClimate(theme, config, live, newCarMemory())
									: buildCarPage(theme, page.name, config, live)
							}
						/>
					</PreviewFrame>
					<p className="ns-hint">{t('Vorschau des Panels, vergrößert, mit Live-Werten.')}</p>
				</div>
				<div className="ns-props">
					<label className="ns-field">
						{t('Art des Autos')}
						<select
							value={config.kind ?? 'own'}
							onChange={e => patch({ kind: e.target.value as CarConfig['kind'] })}
						>
							<option value="own">{t('Eigene Datenpunkte')}</option>
							<option value="byd">{t('BYD (Adapter „byd“)')}</option>
						</select>
					</label>
					{byd ? (
						<BydFields
							config={config}
							patch={patch}
							onPick={onPick}
							socket={props.socket}
							live={live}
							hasPin={props.hasPin}
						/>
					) : (
						<OwnFields
							config={config}
							patch={patch}
							onPick={onPick}
						/>
					)}
				</div>
			</div>
		</div>
	);
}
