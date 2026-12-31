import React, { useEffect, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import {
	DEPARTURE_STOPS,
	departureStops,
	LABEL_LENGTH,
	type DepartureSource,
	type DepartureStop,
} from '../../../src/lib/departurepage';
import type { DeparturesConfig } from '../../../src/lib/pages';
import { t } from '../../../src/lib/i18n';
import NumberField from './number-field';

const SOURCES: readonly DepartureSource[] = ['dbtimetables', 'public-transport'];
const MANUAL = 'manual';

/**
 * Where the departures come from: the adapter, then one of the stops that are set up there.
 *
 * @param props settings and change handler
 * @param props.config settings of the page
 * @param props.onChange change handler
 * @param props.socket connection to ioBroker
 */
export default function DepartureSourceFields(props: {
	config: DeparturesConfig | undefined;
	onChange: (changes: Partial<DeparturesConfig>) => void;
	socket: Connection;
}): React.JSX.Element {
	const { config, onChange, socket } = props;
	const source = config?.source ?? 'dbtimetables';
	/** stops of both adapters, undefined while they load */
	const [stops, setStops] = useState<Record<DepartureSource, DepartureStop[]>>();
	const [manual, setManual] = useState(false);
	useEffect(() => {
		let alive = true;
		const load = (): void => {
			void Promise.all(
				SOURCES.map(name =>
					socket
						.getForeignObjects(DEPARTURE_STOPS[name].pattern, DEPARTURE_STOPS[name].type)
						.then(objects => departureStops(name, objects ?? {}))
						.catch(() => []),
				),
			).then(([dbtimetables, transport]) => {
				if (alive) {
					setStops({ dbtimetables, 'public-transport': transport });
				}
			});
		};
		load();
		// back from the adapter where a stop was added
		window.addEventListener('focus', load);
		return () => {
			alive = false;
			window.removeEventListener('focus', load);
		};
	}, [socket]);

	const found = stops?.[source] ?? [];
	const chosen = config?.stateId
		? undefined
		: found.find(stop => stop.station === config?.station && stop.instance === (config?.instance ?? 0));
	const unknown = !!config?.station && !config.stateId && !chosen;
	const byHand = stops !== undefined && (manual || found.length === 0 || unknown);
	const several = new Set(found.map(stop => stop.instance)).size > 1;

	const settingsOf = (stop: DepartureStop): Partial<DeparturesConfig> => ({
		instance: stop.instance,
		station: stop.station,
		stateId: undefined,
		// a name of one's own stays
		...(config?.label ? {} : { label: stop.name.slice(0, LABEL_LENGTH).trim() }),
	});
	const changeSource = (next: DepartureSource): void => {
		const only = stops?.[next].length === 1 ? stops[next][0] : undefined;
		setManual(false);
		// the stop of one adapter means nothing to the other
		onChange({
			instance: undefined,
			station: undefined,
			stateId: undefined,
			...(only && settingsOf(only)),
			source: next,
		});
	};

	return (
		<>
			<label className="ns-field">
				{t('Adapter')}
				<select
					value={source}
					onChange={e => changeSource(e.target.value as DepartureSource)}
				>
					<option value="dbtimetables">{t('dbtimetables (Deutsche Bahn)')}</option>
					<option value="public-transport">{t('public-transport (HAFAS, EFA, MOTIS …)')}</option>
				</select>
			</label>
			{found.length > 0 && (
				<label className="ns-field">
					{t('Haltestelle')}
					<select
						value={byHand ? MANUAL : chosen ? found.indexOf(chosen) : ''}
						onChange={e => {
							const stop = found[Number(e.target.value)];
							setManual(e.target.value === MANUAL);
							if (stop) {
								onChange(settingsOf(stop));
							} else if (e.target.value === MANUAL) {
								onChange({ stateId: undefined });
							}
						}}
					>
						<option
							value=""
							disabled
						>
							{t('Bitte wählen')}
						</option>
						{found.map((stop, i) => (
							<option
								key={`${stop.instance}.${stop.station}`}
								value={i}
							>
								{several ? `${stop.name} (${source}.${stop.instance})` : stop.name}
							</option>
						))}
						<option value={MANUAL}>{t('Von Hand eintragen')}</option>
					</select>
					<small>{t('Alle Haltestellen, die im Adapter angelegt sind.')}</small>
				</label>
			)}
			{byHand && (
				<>
					<label className="ns-field">
						{t('Instanz')}
						<NumberField
							value={config?.instance ?? 0}
							min={0}
							integer
							onCommit={value => onChange({ instance: value, stateId: undefined })}
						/>
					</label>
					<label className="ns-field">
						{source === 'dbtimetables' ? t('Nummer der Abfahrtstafel') : t('ID der Haltestelle')}
						<input
							value={config?.station ?? ''}
							placeholder={source === 'dbtimetables' ? '0' : '900350163'}
							onChange={e => onChange({ station: e.target.value.trim(), stateId: undefined })}
						/>
						<small>
							{source === 'dbtimetables'
								? t('Aus dem Objektbaum: dbtimetables.0.DepartureTimetable0 → die Zahl am Ende.')
								: t('Aus dem Objektbaum: public-transport.0.Stations.<ID>.json.')}
						</small>
					</label>
				</>
			)}
			{stops && found.length === 0 && (
				<p className="ns-warn">
					{t(
						'⚠ Keine Haltestelle gefunden. Lege sie im Adapter „%s“ an und schalte sie ein, dann erscheint sie hier.',
						source,
					)}
				</p>
			)}
		</>
	);
}
