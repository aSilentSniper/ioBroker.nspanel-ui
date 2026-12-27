import React, { useEffect, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import {
	buildCarClimate,
	buildCarPage,
	CAR_COLORS,
	CAR_VALUES,
	carBase,
	carModelName,
	carSlotRect,
	carSlots,
	carValueRect,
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
import EditorHeader from './editor-header';
import IdField from './id-field';
import { useLive } from './live';
import NumberField from './number-field';
import PictureEditor, { type Region } from './picture-editor';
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

interface CarFieldProps {
	config: CarConfig;
	patch: (changes: Partial<CarConfig>) => void;
	onPick: Props['onPick'];
}

function ChargingFields({ config, patch, onPick }: CarFieldProps): React.JSX.Element {
	return (
		<>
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
		</>
	);
}

function ValueFields(props: {
	value: CarValueConfig;
	patch: (changes: Partial<CarValueConfig>) => void;
	onPick: Props['onPick'];
	onDelete: () => void;
}): React.JSX.Element {
	const { value, patch, onPick, onDelete } = props;
	return (
		<>
			<TextField
				label={t('Name')}
				value={value.name}
				limit={12}
				onChange={name => patch({ name })}
			/>
			<IdField
				label={t('Datenpunkt')}
				value={value.id}
				onChange={id => patch({ id: id || undefined })}
				onPick={onPick}
			/>
			<div className="ns-pair">
				<TextField
					label={t('Einheit (optional)')}
					value={value.unit}
					limit={6}
					onChange={unit => patch({ unit: unit || undefined })}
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
						onCommit={decimals => patch({ decimals })}
					/>
				</label>
				<TextField
					label={t('Text bei true (optional)')}
					value={value.onText}
					limit={9}
					placeholder={t('AN')}
					onChange={text => patch({ onText: text || undefined })}
				/>
				<TextField
					label={t('Text bei false (optional)')}
					value={value.offText}
					limit={9}
					placeholder={t('AUS')}
					onChange={text => patch({ offText: text || undefined })}
				/>
			</div>
			<label className="ns-field">
				{t('Rot anzeigen')}
				<select
					value={value.alert ?? ''}
					onChange={e => patch({ alert: (e.target.value || undefined) as CarValueConfig['alert'] })}
				>
					<option value="">{t('nie')}</option>
					<option value="true">{t('bei true')}</option>
					<option value="false">{t('bei false')}</option>
				</select>
			</label>
			<button
				type="button"
				className="ns-btn danger"
				onClick={onDelete}
			>
				{t('Wert löschen')}
			</button>
		</>
	);
}

/** what the places beside the car can show */
function slotLabels(): Record<CarSlot, string> {
	return {
		lock: t('Schloss'),
		climate: t('Klima an/aus'),
		seat: t('Sitz- und Lenkradheizung'),
		battery: t('Akku vorwärmen'),
		windows: t('Fenster schließen'),
		find: t('Auto suchen (blinkt und hupt)'),
		flash: t('Nur blinken'),
		refresh: t('Werte neu laden'),
		inside: t('Innentemperatur'),
		outside: t('Außentemperatur'),
		consumption: t('Verbrauch der letzten 50 km'),
		none: t('leer'),
	};
}

const VALUE_SLOTS: readonly CarSlot[] = ['inside', 'outside', 'consumption', 'none'];

function SlotFields(
	props: Omit<CarFieldProps, 'onPick'> & { slot: CarSlot; onSlot: (slot: CarSlot) => void; hasPin: boolean },
): React.JSX.Element {
	const { config, patch, slot, onSlot, hasPin } = props;
	const labels = slotLabels();
	const choice = (title: string, keys: readonly CarSlot[]): React.JSX.Element => (
		<div
			className="ns-options"
			role="group"
			aria-label={title}
		>
			<small>{title}</small>
			{keys.map(key => (
				<button
					key={key}
					type="button"
					className={`ns-btn${key === slot ? ' on' : ''}`}
					aria-pressed={key === slot}
					onClick={() => onSlot(key)}
				>
					{labels[key]}
				</button>
			))}
		</div>
	);
	return (
		<>
			{choice(
				t('Knopf'),
				CAR_SLOTS.filter(key => !VALUE_SLOTS.includes(key)),
			)}
			{choice(t('Nur anzeigen'), VALUE_SLOTS)}
			{slot === 'lock' && (
				<Switch
					label={t('Aufschließen nur mit PIN')}
					on={config.pin === true}
					onChange={pin => patch({ pin: pin || undefined })}
					help={t('Aus = ein zweiter Tipp innerhalb von 4 Sekunden schließt auf.')}
				/>
			)}
			{slot === 'lock' && config.pin && !hasPin && (
				<p className="ns-warn">
					{t(
						'⚠ Noch keine PIN gesetzt: Am Panel lässt sich das Auto nicht aufschließen. Die PIN steht unter Anzeige.',
					)}
				</p>
			)}
			{slot === 'battery' && (
				<p className="ns-hint">
					{t(
						'Akku vorwärmen kann nicht jedes Modell. Der Sealion 7 nimmt den Befehl nach heutigem Stand nicht an.',
					)}
				</p>
			)}
			{!VALUE_SLOTS.includes(slot) && (
				<p className="ns-hint">
					{t(
						'Die Knöpfe gehen über die BYD-Cloud. Dafür muss im Adapter „byd“ die Steuer-PIN aus der BYD-App stehen.',
					)}
				</p>
			)}
		</>
	);
}

function BydCarFields(
	props: CarFieldProps & { socket: Connection; live: ReturnType<typeof useLive> },
): React.JSX.Element {
	const { config, patch, onPick, socket, live } = props;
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
	const colors: Record<CarColor, string> = {
		silver: t('Silber'),
		white: t('Weiß'),
		black: t('Schwarz'),
		blue: t('Blau'),
	};
	return (
		<>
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
			<div className="ns-pair">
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
		</>
	);
}

/**
 * The car page: a click on a part of its picture opens the settings of this part.
 *
 * @param props page and change handlers
 */
export default function CarEditor(props: Props): React.JSX.Element {
	const { page, onPatch, onPick } = props;
	const config: CarConfig = page.car ?? {};
	const live = useLive();
	const [confirm, confirmDialog] = useConfirm();
	const [climate, setClimate] = useState(false);
	const byd = isByd(config);
	// what is needed first is open at once
	const [open, setOpen] = useState<string | undefined>(
		byd ? (config.base ? undefined : 'car') : config.levelId ? undefined : 'level',
	);
	const patch = (changes: Partial<CarConfig>): void => onPatch({ car: { ...config, ...changes } });
	const theme = { ...themeOf(props.accent), centered: true };
	const showClimate = climate && hasCarClimate(config, live);
	const fields = { config, patch, onPick };

	const values = (config.values ?? []).slice(0, CAR_VALUES);
	const add = (): void => {
		patch({ values: [...values, { name: t('Wert %s', values.length + 1) }] });
		setOpen(`value${values.length}`);
	};

	const regions: Region[] = [
		{
			key: 'page',
			label: t('Seite'),
			rect: [68, 12, 258, 40],
			settings: (
				<>
					<TextField
						label={t('Name (Titel auf dem Panel)')}
						value={page.name}
						limit={12}
						hard
						onChange={name => onPatch({ name })}
					/>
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
				</>
			),
		},
	];
	if (byd) {
		const slots = carSlots(config, live);
		regions.push(
			{
				key: 'car',
				label: t('Auto'),
				rect: [20, 64, 212, 240],
				settings: (
					<BydCarFields
						{...fields}
						socket={props.socket}
						live={live}
					/>
				),
			},
			...slots.map((slot, i) => ({
				key: `slot${i}`,
				label: t('Platz %s', i + 1),
				rect: carSlotRect(i),
				empty: slot === 'none' ? '＋' : undefined,
				settings: (
					<SlotFields
						config={config}
						patch={patch}
						slot={slot}
						onSlot={next => patch({ slots: slots.map((old, j) => (j === i ? next : old)) })}
						hasPin={props.hasPin}
					/>
				),
			})),
		);
	} else {
		regions.push(
			{
				key: 'lock',
				label: t('Schloss'),
				rect: [334, 14, 126, 34],
				empty: config.lockId || config.chargingId ? undefined : t('＋ Schloss'),
				settings: (
					<IdField
						label={t('Schloss (optional)')}
						value={config.lockId}
						onChange={id => patch({ lockId: id || undefined })}
						onPick={onPick}
						help={t('true = verriegelt. Steht oben rechts und auf der Kachel.')}
					/>
				),
			},
			{
				key: 'level',
				label: t('Akku'),
				rect: [20, 64, 440, 150],
				settings: (
					<>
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
					</>
				),
			},
			{
				key: 'charging',
				label: t('Laden'),
				rect: [28, 178, 204, 28],
				empty: config.levelId && !config.chargingId && !config.pluggedId ? t('＋ Laden') : undefined,
				settings: <ChargingFields {...fields} />,
			},
			...values.map((value, i) => ({
				key: `value${i}`,
				label: value.name || t('Wert %s', i + 1),
				rect: carValueRect(i, values.length),
				settings: (
					<ValueFields
						value={value}
						patch={changes =>
							patch({ values: values.map((old, j) => (j === i ? { ...old, ...changes } : old)) })
						}
						onPick={onPick}
						onDelete={() =>
							confirm({
								title: t('Wert „%s“ löschen?', value.name || t('ohne Name')),
								text: t('Seine Einstellungen gehen verloren.'),
								ok: t('Löschen'),
								run: () => {
									patch({ values: values.filter((_, j) => j !== i) });
									setOpen(undefined);
								},
							})
						}
					/>
				),
			})),
		);
		if (values.length === 0) {
			regions.push({
				key: 'add',
				label: t('＋ Wert'),
				rect: carValueRect(0, 1),
				empty: t('＋ Wert'),
				run: add,
			});
		}
	}

	return (
		<div>
			<EditorHeader
				title={t('Seite: %s', page.name)}
				onBack={props.onBack}
			>
				<span style={{ flexGrow: 1 }} />
				{!byd && values.length > 0 && values.length < CAR_VALUES && (
					<button
						type="button"
						className="ns-btn"
						onClick={add}
					>
						{t('＋ Wert')}
					</button>
				)}
				{hasCarClimate(config, live) && (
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
			<PictureEditor
				page={
					showClimate
						? buildCarClimate(theme, config, live, newCarMemory())
						: buildCarPage(theme, page.name, config, live)
				}
				regions={showClimate ? [] : regions}
				open={open}
				onOpen={setOpen}
			/>
			<p className="ns-hint">
				{t('Zum Bearbeiten im Bild anklicken, was du ändern willst. Die Werte sind live.')}
			</p>
			{confirmDialog}
		</div>
	);
}
