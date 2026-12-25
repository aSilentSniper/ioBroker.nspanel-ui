import { t } from '../../../src/lib/i18n';
import React, { useState } from 'react';
import type { StateValue } from '../../../src/lib/draw';
import type { PageConfig, WallboxConfig, WallboxStateMap } from '../../../src/lib/pages';
import { buildWallboxPage } from '../../../src/lib/powerpage';
import BoxesPreview from './boxes-preview';
import EditorHeader from './editor-header';
import IdField from './id-field';
import { useLive } from './live';
import NumberField from './number-field';
import PreviewFrame from './preview-frame';
import TextField from './text-field';

interface Props {
	page: PageConfig;
	onPatch: (changes: Partial<PageConfig>) => void;
	onBack: () => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}

type Element = 'power' | 'state' | 'energy' | 'duration' | 'button';

/** which element a box of the full page belongs to (same order as in powerpage.ts) */
const WALLBOX_ELEMENTS: Element[] = ['power', 'energy', 'duration', 'button'];

/** short names for the element list next to the preview (keyboard and screen readers) */
const ELEMENT_NAMES: Record<Element, string> = {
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

/**
 * Preview and settings of the wallbox page.
 *
 * @param props page, change handler and datapoint picker
 */
export default function WallboxEditor(props: Props): React.JSX.Element {
	const { page, onPatch, onPick } = props;
	const wallbox: WallboxConfig = page.wallbox ?? {};
	const patchWallbox = (changes: Partial<WallboxConfig>): void => onPatch({ wallbox: { ...wallbox, ...changes } });
	const [selected, setSelected] = useState<Element>('power');

	// the preview always shows every element; the ones without a datapoint are dim
	const fullWallbox: WallboxConfig = {
		...wallbox,
		powerId: wallbox.powerId || '#power',
		energyId: wallbox.energyId || '#kwh',
		durationId: wallbox.durationId || '#min',
		enableId: wallbox.enableId || '#enable',
	};
	const live = useLive();
	const get = (id: string): StateValue | undefined => (id.startsWith('#') ? undefined : live(id));
	const shown = buildWallboxPage(fullWallbox, get);
	// every element once, the chip of the wallbox in reading order after the big tile
	const choices: Element[] = ['power', 'state', 'energy', 'duration', 'button'];

	const configured = (element: Element): boolean => {
		switch (element) {
			case 'power':
				return !!wallbox.powerId;
			case 'state':
				return !!wallbox.stateId || !!wallbox.chargingId || !!wallbox.connectedId;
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

	let form: React.JSX.Element;
	switch (selected) {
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
					{idField(t('Ladestatus (Zahl oder Buchstabe, optional)'), wallbox.stateId, id =>
						patchWallbox({ stateId: id }),
					)}
					{wallbox.stateId ? (
						<>
							<label className="ns-field">
								{t('Bedeutung der Werte')}
								<select
									value={wallbox.stateMap ?? 'own'}
									onChange={e => patchWallbox({ stateMap: e.target.value as WallboxStateMap })}
								>
									<option value="weidmueller">{t('Weidmüller AC SMART (0 bis 15)')}</option>
									<option value="iec">{t('A bis F (IEC 61851)')}</option>
									<option value="own">{t('Eigene Werte')}</option>
								</select>
							</label>
							{(wallbox.stateMap ?? 'own') === 'own' && (
								<>
									<TextField
										label={t('Werte für „lädt“')}
										value={wallbox.chargingValues}
										limit={40}
										placeholder="3, 4"
										onChange={chargingValues => patchWallbox({ chargingValues })}
									/>
									<TextField
										label={t('Werte für „verbunden“')}
										value={wallbox.connectedValues}
										limit={40}
										placeholder="1, 2"
										onChange={connectedValues => patchWallbox({ connectedValues })}
									/>
									<TextField
										label={t('Werte für „Fehler“')}
										value={wallbox.errorValues}
										limit={40}
										placeholder="9"
										onChange={errorValues => patchWallbox({ errorValues })}
									/>
									<p className="ns-hint">
										{t('Mehrere Werte mit Komma trennen. Alle anderen bedeuten „kein Auto“.')}
									</p>
								</>
							)}
						</>
					) : (
						<>
							{idField(t('Lädt (boolean, sonst gilt über 100 W)'), wallbox.chargingId, id =>
								patchWallbox({ chargingId: id }),
							)}
							{idField(t('Auto verbunden (boolean)'), wallbox.connectedId, id =>
								patchWallbox({ connectedId: id }),
							)}
						</>
					)}
				</>
			);
			break;
		case 'energy':
			form = (
				<>
					{idField(t('Geladene Energie'), wallbox.energyId, id => patchWallbox({ energyId: id }))}
					<label className="ns-field">
						{t('Einheit der Energie')}
						<select
							value={wallbox.energyUnit ?? 'kWh'}
							onChange={e => patchWallbox({ energyUnit: e.target.value as 'kWh' | 'Wh' | 'mWh' })}
						>
							<option value="kWh">kWh</option>
							<option value="Wh">Wh</option>
							<option value="mWh">mWh</option>
						</select>
					</label>
				</>
			);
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
			form = (
				<>
					{idField(t('Laden erlaubt (der Knopf schaltet um)'), wallbox.enableId, id =>
						patchWallbox({ enableId: id }),
					)}
					<label className="ns-field">
						{t('Wert für „Laden starten“ (nur bei Zahlen)')}
						<NumberField
							value={wallbox.enableValue}
							min={1}
							optional
							placeholder="1"
							onCommit={enableValue => patchWallbox({ enableValue })}
						/>
						<small>{t('Bei true/false egal. „Laden stoppen“ schreibt 0.')}</small>
					</label>
				</>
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
							elements={WALLBOX_ELEMENTS}
							chip="state"
							selected={selected}
							configured={configured}
							onSelect={setSelected}
						/>
					</PreviewFrame>
					<p className="ns-help">
						{t(
							'Element anklicken oder in der Liste wählen = Datenpunkt einstellen · blasse Elemente haben noch keinen Datenpunkt und fehlen auf dem Panel · die Werte sind live',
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
