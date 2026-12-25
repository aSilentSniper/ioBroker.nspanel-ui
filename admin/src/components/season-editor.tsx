import React, { useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import {
	FIREWORKS_TFT,
	PAUSE_MINUTES,
	PAUSE_SECONDS,
	SEASON_IDS,
	SEASONS,
	seasonConfig,
	SNOW_TFT,
	type SeasonId,
} from '../../../src/lib/season';
import type { PanelEntry } from '../../../src/lib/panelconfig';
import { t } from '../../../src/lib/i18n';
import NumberField from './number-field';
import Switch from './switch';

/**
 * Seasonal decoration of boot animation and screensaver, and the fireworks at New Year.
 *
 * @param props settings of the element
 * @param props.native adapter settings, the decoration is the same for all panels
 * @param props.panel panel the fireworks are tried out on
 * @param props.online is this panel reachable?
 * @param props.unsaved settings wait to be saved
 * @param props.socket connection to ioBroker
 * @param props.adapterName name of the adapter
 * @param props.instance number of the instance
 * @param props.onChange handler for a changed setting
 */
export default function SeasonEditor(props: {
	native: Record<string, any>;
	panel: PanelEntry;
	online: boolean;
	unsaved: boolean;
	socket: Connection;
	adapterName: string;
	instance: number;
	onChange: (attr: string, value: any) => void;
}): React.JSX.Element {
	const [message, setMessage] = useState('');
	const config = seasonConfig(props.native);
	const modes = [
		['off', t('Aus'), t('Das Panel sieht das ganze Jahr gleich aus.')],
		['auto', t('Automatisch nach Datum'), t('Der Adapter wählt den Anlass nach dem Datum.')],
		['fixed', t('Fest gewählt'), t('Der gewählte Anlass bleibt, bis du ihn änderst.')],
	] as const;

	const winters = [
		['lights', t('Nur Lichterkette'), t('Nichts bewegt sich.')],
		['pause', t('Schneepause'), t('Dazu füllt ab und zu eine Winterszene mit Schneefall das ganze Bild.')],
	] as const;

	const skip = (id: SeasonId, on: boolean): void =>
		props.onChange('seasonSkipped', on ? config.skipped.filter(entry => entry !== id) : [...config.skipped, id]);

	const preview = (): void => {
		setMessage('');
		const noAnswer = (): void => setMessage(t('Keine Antwort: Läuft der Adapter? Neue Panels vorher speichern.'));
		props.socket
			.sendTo<{ error?: string } | undefined>(`${props.adapterName}.${props.instance}`, 'fireworks', {
				panel: props.panel.id,
			})
			.then(answer => (answer ? setMessage(answer.error ? t('Fehler: %s', answer.error) : '') : noAnswer()))
			.catch(noAnswer);
	};

	// by date without New Year there are no fireworks either
	const newYear = config.mode === 'fixed' || !config.skipped.includes('silvester');

	return (
		<div className="ns-card">
			<h2>{t('Jahreszeiten')}</h2>
			<p className="ns-hint">{t('Schmückt Boot-Animation und Schoner. Gilt für alle Panels.')}</p>
			<div
				className="ns-choices"
				role="radiogroup"
				aria-label={t('Jahreszeiten')}
			>
				{modes.map(([value, label, help]) => (
					<button
						key={value}
						type="button"
						role="radio"
						aria-checked={config.mode === value}
						className={`ns-choice${config.mode === value ? ' on' : ''}`}
						onClick={() => props.onChange('seasonMode', value)}
					>
						<span
							className="ns-choice-dot"
							aria-hidden="true"
						/>
						<b>{label}</b>
						<small>{help}</small>
					</button>
				))}
			</div>
			{config.mode === 'auto' &&
				SEASON_IDS.map(id => (
					<Switch
						key={id}
						label={SEASONS[id].label}
						help={SEASONS[id].when}
						on={!config.skipped.includes(id)}
						onChange={on => skip(id, on)}
					/>
				))}
			{config.mode === 'fixed' && (
				<div className="ns-fields">
					<label className="ns-field">
						{t('Anlass')}
						<select
							value={config.fixed}
							onChange={e => props.onChange('seasonFixed', e.target.value)}
						>
							{SEASON_IDS.map(id => (
								<option
									key={id}
									value={id}
								>
									{SEASONS[id].label}
								</option>
							))}
						</select>
					</label>
				</div>
			)}
			{config.mode !== 'off' && (
				<>
					<h3>{t('Wo')}</h3>
					<Switch
						label={t('Boot-Animation')}
						help={t('Braucht die Display-Software %s.', FIREWORKS_TFT)}
						on={config.boot}
						onChange={on => props.onChange('seasonBoot', on)}
					/>
					<Switch
						label={t('Schoner')}
						help={t(
							'Countdown und Grüße, dazu Lichterkette und Schnee. Die brauchen die Display-Software %s.',
							SNOW_TFT,
						)}
						on={config.saver}
						onChange={on => props.onChange('seasonSaver', on)}
					/>
					{config.saver && (
						<div
							className="ns-choices"
							role="radiogroup"
							aria-label={t('Schoner')}
						>
							{winters.map(([value, label, help]) => (
								<button
									key={value}
									type="button"
									role="radio"
									aria-checked={config.winter === value}
									className={`ns-choice${config.winter === value ? ' on' : ''}`}
									onClick={() => props.onChange('seasonWinter', value)}
								>
									<span
										className="ns-choice-dot"
										aria-hidden="true"
									/>
									<b>{label}</b>
									<small>{help}</small>
								</button>
							))}
						</div>
					)}
					{config.saver && config.winter === 'pause' && (
						<div className="ns-fields">
							<label className="ns-field">
								{t('Schoner dazwischen (Minuten)')}
								<NumberField
									value={config.pauseEvery}
									min={PAUSE_MINUTES.min}
									max={PAUSE_MINUTES.max}
									integer
									onCommit={value =>
										props.onChange('seasonPauseEvery', value ?? PAUSE_MINUTES.standard)
									}
								/>
							</label>
							<label className="ns-field">
								{t('Dauer der Schneepause (Sekunden)')}
								<NumberField
									value={config.pauseSeconds}
									min={PAUSE_SECONDS.min}
									max={PAUSE_SECONDS.max}
									integer
									onCommit={value =>
										props.onChange('seasonPauseSeconds', value ?? PAUSE_SECONDS.standard)
									}
								/>
							</label>
						</div>
					)}
					{newYear && (
						<>
							<Switch
								label={t('Feuerwerk um Mitternacht')}
								help={t(
									'Am 1.1. ab 0 Uhr, bis jemand das Panel antippt, höchstens bis 6 Uhr. Braucht die Display-Software %s.',
									FIREWORKS_TFT,
								)}
								on={config.midnight}
								onChange={on => props.onChange('seasonMidnight', on)}
							/>
							{config.midnight && (
								<>
									<Switch
										label={t('Feuerwerk auch bei Nachtabschaltung')}
										help={t('Das Display geht dafür auch nachts so hell an wie in Benutzung.')}
										on={config.midnightAtNight}
										onChange={on => props.onChange('seasonMidnightAtNight', on)}
									/>
									<button
										type="button"
										className="ns-btn"
										disabled={!props.online || props.unsaved}
										onClick={preview}
									>
										{t('Feuerwerk am Panel ansehen')}
									</button>
									<p className="ns-hint">
										{t(
											'Läuft auf „%s“, bis du es antippst, höchstens 5 Minuten.',
											props.panel.name,
										)}
									</p>
									{message && (
										<p
											className="ns-warn"
											role="status"
										>
											{message}
										</p>
									)}
								</>
							)}
						</>
					)}
				</>
			)}
		</div>
	);
}
