import React, { useEffect, useState } from 'react';
import type { AdminConnection as Connection } from '@iobroker/adapter-react-v5';
import type { PageConfig } from '../../../src/lib/pages';
import { newPanel, panelPath, panelProblems, type PanelEntry } from '../../../src/lib/panelconfig';
import { migrationGuideUrl, panelSteps, updateAction, updateProgress, type UpdateKind } from '../../../src/lib/device';
import { useConfirm } from './confirm';
import IdField from './id-field';
import NumberField from './number-field';
import Switch from './switch';
import { t } from '../../../src/lib/i18n';

interface PanelsEditorProps {
	panels: PanelEntry[];
	/** the panel shown in detail */
	selected: PanelEntry;
	onSelect: (id: string) => void;
	onChange: (panels: PanelEntry[]) => void;
	/** pages the selected panel can start on */
	pages: PageConfig[];
	onPick: (current: string, apply: (id: string) => void) => void;
	socket: Connection;
	adapterName: string;
	instance: number;
	/** the adapter does not run: what the panels reported may be old */
	stopped: boolean;
}

type Status = Partial<
	Record<'online' | 'ip' | 'driver' | 'tft' | 'tasmota' | 'model' | 'flash', string | number | boolean | null>
>;
const STATUS_KEYS = ['online', 'ip', 'driver', 'tft', 'tasmota', 'model', 'flash'] as const;

const NO_ANSWER_MS = 5000;
/** names of what can be updated, in the language of the admin */
const WHAT: Record<UpdateKind, () => string> = {
	tft: () => t('Display-Software'),
	driver: () => t('Treiber'),
	tasmota: () => 'Tasmota',
};

/**
 * List of the panels, and everything that belongs to one panel: topic, start page, buttons, status and updates.
 *
 * @param props panels and change handlers
 */
export default function PanelsEditor(props: PanelsEditorProps): React.JSX.Element {
	const { panels, selected, socket } = props;
	const adapter = `${props.adapterName}.${props.instance}`;
	const [status, setStatus] = useState<Record<string, Status>>({});
	const [shipped, setShipped] = useState<{ tft?: string; driver?: string; tasmota?: string }>({});
	const [message, setMessage] = useState('');
	const [confirm, confirmDialog] = useConfirm();
	const problems = panelProblems(panels);
	const ids = panels.map(panel => panel.id).join();

	// what the panels report, refreshed every few seconds
	useEffect(() => {
		let alive = true;
		const read = (): void => {
			for (const panel of panels) {
				for (const key of STATUS_KEYS) {
					socket
						.getState(`${adapter}.${panelPath(panel.id)}.info.${key}`)
						.then(state => {
							if (alive) {
								setStatus(old => ({
									...old,
									[panel.id]: { ...old[panel.id], [key]: state?.val ?? undefined },
								}));
							}
						})
						.catch(() => undefined);
				}
			}
		};
		read();
		const timer = setInterval(read, 3000);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	}, [socket, adapter, ids]);

	useEffect(() => {
		ask('versions', {})
			.then(answer => answer && setShipped(answer))
			.catch(() => undefined);
	}, [socket, adapter]);

	/**
	 * Asks the running adapter; a stopped one never answers.
	 *
	 * @param command what to do
	 * @param data its details
	 */
	function ask(command: string, data: Record<string, string>): Promise<Record<string, any> | undefined> {
		return Promise.race([
			socket.sendTo<Record<string, any> | undefined>(adapter, command, data),
			new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), NO_ANSWER_MS)),
		]);
	}

	const edit = (change: Partial<PanelEntry>): void =>
		props.onChange(panels.map(panel => (panel.id === selected.id ? { ...panel, ...change } : panel)));

	const add = (from?: PanelEntry): void => {
		const panel = newPanel(panels, from);
		props.onChange([...panels, panel]);
		props.onSelect(panel.id);
	};

	const remove = (): void =>
		confirm({
			title: t('Panel „%s“ löschen?', selected.name),
			text: t('Seine Datenpunkte werden gelöscht.'),
			ok: t('Löschen'),
			run: () => {
				const rest = panels.filter(panel => panel.id !== selected.id);
				props.onChange(rest);
				props.onSelect(rest[0].id);
			},
		});

	const update = (what: UpdateKind): void =>
		confirm({
			title: t('%s von „%s“ aktualisieren?', WHAT[what](), selected.name),
			text:
				what === 'tft'
					? t('Das Panel zeigt dabei nichts an und darf nicht vom Strom getrennt werden (ca. 5 Minuten).')
					: what === 'driver'
						? t('Tasmota startet dabei neu.')
						: t(
								'Tasmota lädt die neue Version selbst von ota.tasmota.com und startet neu (1 bis 2 Minuten). Das Panel bitte nicht vom Strom trennen.',
							),
			ok: t('Aktualisieren'),
			safe: true,
			run: () => {
				setMessage('');
				void ask('update', { panel: selected.id, what }).then(answer =>
					setMessage(
						!answer
							? t('Keine Antwort: Läuft der Adapter? Neue Panels vorher speichern.')
							: answer.error
								? t('Fehler: %s', t(answer.error))
								: '',
					),
				);
			},
		});

	const measureTouch = (): void => {
		setMessage('');
		ask('touchTest', { panel: selected.id })
			.then(answer =>
				setMessage(
					!answer
						? t('Keine Antwort: Läuft der Adapter? Neue Panels vorher speichern.')
						: answer.error
							? t('Fehler: %s', t(answer.error))
							: '',
				),
			)
			.catch(() => setMessage(t('Keine Antwort: Läuft der Adapter? Neue Panels vorher speichern.')));
	};

	const shown = status[selected.id] ?? {};
	const progress = updateProgress(shown.flash);
	const steps = props.stopped ? [] : panelSteps(selected.topic, status[selected.id], shipped.tft);
	// the serial bridge: the simulator takes its HMI from the Nextion Editor
	const simulator = String(shown.driver ?? '').startsWith('bridge-');
	const version = (have: string | number | boolean | null | undefined): string =>
		have === undefined || have === '' ? t('unbekannt') : String(have);
	const online = (panel: Status | undefined): string =>
		props.stopped
			? t('unbekannt')
			: !panel || !('online' in panel)
				? t('wird gelesen …')
				: panel.online
					? t('online')
					: t('offline');
	const updateRow = (what: UpdateKind): React.JSX.Element[] => {
		const action = updateAction({
			have: shown[what] as string | undefined,
			shipped: shipped[what],
			online: shown.online === true && !props.stopped,
			simulator,
		});
		return [
			<td key="version">
				{version(shown[what])}
				{action.shipped && (
					<em>
						{' '}
						→ {action.shipped} {t('verfügbar')}
					</em>
				)}
				{action.current && t(' (aktuell)')}
			</td>,
			<td key="action">
				{/* Tasmota is only offered when there is something newer; reinstalling it makes no sense */}
				{(what !== 'tasmota' || action.shipped) && (
					<button
						type="button"
						className={`ns-btn${action.shipped ? ' primary' : ''}`}
						disabled={!!action.reason}
						onClick={() => update(what)}
					>
						{action.label}
					</button>
				)}
				{action.reason && (what !== 'tasmota' || action.shipped) && (
					<small className="ns-reason">{action.reason}</small>
				)}
			</td>,
		];
	};

	return (
		<>
			<div className="ns-card">
				<h2>{t('Panels')}</h2>
				<p className="ns-hint">
					{t('Alle Panels dieser Instanz teilen sich die MQTT-Verbindung.')}
					{panels.length > 1 &&
						t(
							' Klick auf ein Panel, um es zu bearbeiten (oder oben im Kopf). Ob ein Bereich eigene Einstellungen hat, stellst du im Bereich selbst ein.',
						)}
				</p>
				<div className="ns-panels">
					{panels.map(panel => (
						<button
							type="button"
							key={panel.id}
							className={`ns-panel-row${panel.id === selected.id ? ' on' : ''}`}
							aria-current={panel.id === selected.id ? 'true' : undefined}
							onClick={() => props.onSelect(panel.id)}
						>
							<span className={`ns-dot${status[panel.id]?.online ? ' ok' : ''}`} />
							<b>{panel.name || panel.id}</b>
							<small>{panel.topic || t('kein Topic')}</small>
							{problems[panel.id] ? (
								<em>{problems[panel.id]}</em>
							) : (
								<small>
									{status[panel.id]?.online && !props.stopped
										? status[panel.id]?.ip || 'online'
										: online(status[panel.id])}
								</small>
							)}
						</button>
					))}
				</div>
				<div className="ns-actions">
					<button
						type="button"
						className="ns-btn"
						onClick={() => add()}
					>
						{t('＋ Panel')}
					</button>
					<button
						type="button"
						className="ns-btn"
						title={t('Kopie von „%s“ anlegen', selected.name)}
						onClick={() => add(selected)}
					>
						{t('＋ Kopie')}
					</button>
					<button
						type="button"
						className="ns-btn danger"
						disabled={panels.length <= 1}
						onClick={remove}
					>
						{t('Panel löschen')}
					</button>
				</div>
				{panels.length <= 1 && (
					<small className="ns-reason">{t('Das letzte Panel lässt sich nicht löschen.')}</small>
				)}
			</div>

			<div className="ns-card">
				<h2>{selected.name || selected.id}</h2>
				<div className="ns-fields">
					<label className="ns-field">
						{t('Name')}
						<input
							value={selected.name}
							onChange={e => edit({ name: e.target.value })}
						/>
					</label>
					<label className="ns-field">
						{t('Panel-Topic')}
						<input
							value={selected.topic}
							onChange={e => edit({ topic: e.target.value.trim() })}
						/>
						<small>{t('Tasmota-Topic des Panels')}</small>
					</label>
					<label className="ns-field">
						{t('Startseite')}
						<select
							value={selected.startPage}
							onChange={e => edit({ startPage: e.target.value })}
						>
							<option value="plan">{t('Grundriss')}</option>
							<option value="menu">{t('Menü')}</option>
							{props.pages.map(page => (
								<option
									key={page.id}
									value={`page:${page.id}`}
								>
									{page.name}
								</option>
							))}
						</select>
						<small>{t('Hier startet das Panel. Die Zeiten dazu stehen unter Anzeige.')}</small>
					</label>
					<label className="ns-field">
						{t('Temperatur-Korrektur (°C)')}
						<NumberField
							value={selected.tempOffset ?? 0}
							min={-10}
							max={10}
							onCommit={value => edit({ tempOffset: value ?? 0 })}
						/>
						<small>{t('Der Fühler sitzt hinter dem Display und misst zu viel, z. B. -2.')}</small>
					</label>
					{(['touchX', 'touchY'] as const).map(key => (
						<label
							key={key}
							className="ns-field"
						>
							{key === 'touchX' ? t('Touch-Ausgleich X (px)') : t('Touch-Ausgleich Y (px)')}
							<NumberField
								value={selected[key] ?? 0}
								min={-60}
								max={60}
								onCommit={value => edit({ [key]: value || undefined })}
							/>
							<small>
								{t('Wird zu jedem Tap addiert. „Touch messen“ unter Status zeigt den Wert am Panel.')}
							</small>
						</label>
					))}
				</div>
			</div>

			<div className="ns-card">
				<h2>{t('Status und Update')}</h2>
				{steps.length > 0 && (
					<div className="ns-setup">
						<h3 className="ns-title">{t('So geht es mit „%s“ weiter', selected.name || selected.id)}</h3>
						<ol>
							{steps.map(step => (
								<li
									key={step.text}
									className={step.state}
								>
									<span aria-hidden="true">
										{step.state === 'ok' ? '✓' : step.state === 'bad' ? '✕' : '…'}
									</span>
									<span>
										{step.text}
										<span className="ns-sr">
											{step.state === 'ok'
												? t(': erledigt')
												: step.state === 'bad'
													? t(': fehlt')
													: t(': offen')}
										</span>
										{step.todo && <small>{step.todo}</small>}
									</span>
								</li>
							))}
						</ol>
						<p className="ns-hint">
							{t('Lief auf dem Panel schon etwas anderes?')}{' '}
							<a
								href={migrationGuideUrl()}
								target="_blank"
								rel="noreferrer"
							>
								{t('Umstieg ↗')}
							</a>
						</p>
					</div>
				)}
				<table className="ns-status-table">
					<tbody>
						<tr>
							<th>{t('Verbindung')}</th>
							<td>{props.stopped ? t('unbekannt, der Adapter läuft nicht') : online(shown)}</td>
							<td />
						</tr>
						<tr>
							<th>{t('IP-Adresse')}</th>
							<td>{version(shown.ip)}</td>
							<td />
						</tr>
						<tr>
							<th>{t('Display-Modell')}</th>
							<td>{version(shown.model)}</td>
							<td />
						</tr>
						<tr>
							<th>{t('Display-Software')}</th>
							{updateRow('tft')}
						</tr>
						<tr>
							<th>{t('Treiber')}</th>
							{updateRow('driver')}
						</tr>
						{!simulator && (
							<tr>
								<th>Tasmota</th>
								{updateRow('tasmota')}
							</tr>
						)}
						<tr>
							<th>{t('Touch')}</th>
							<td>{t('5 Kreuze am Panel antippen, danach steht dort der Ausgleich.')}</td>
							<td>
								<button
									type="button"
									className="ns-btn"
									disabled={shown.online !== true || props.stopped}
									onClick={measureTouch}
								>
									{t('Touch messen')}
								</button>
							</td>
						</tr>
					</tbody>
				</table>
				{progress && (
					<div
						className={`ns-progress ${progress.state}`}
						role="progressbar"
						aria-label={progress.label}
						aria-valuenow={progress.percent}
					>
						<div>
							<span>{progress.label}</span>
							{progress.state === 'running' && progress.percent !== undefined && (
								<b>{progress.percent} %</b>
							)}
						</div>
						{progress.state !== 'error' && (
							<i>
								<u
									className={progress.percent === undefined ? 'waiting' : ''}
									style={{ width: `${progress.percent ?? 30}%` }}
								/>
							</i>
						)}
					</div>
				)}
				{message && (
					<div
						className="ns-error"
						role="alert"
					>
						{message}
					</div>
				)}
			</div>

			<div className="ns-card">
				<h2>{t('Tasten und Relais')}</h2>
				<p className="ns-hint">
					{t('Tasten und Relais laufen getrennt: Eine Taste schaltet kein Relais von allein. Unter')}{' '}
					<code>{panelPath(selected.id)}</code> {t('liegen die Datenpunkte')} <code>button1</code>,{' '}
					<code>button2</code> {t('(Wert single, double, triple oder long) und')} <code>relay1</code>,{' '}
					<code>relay2</code>{' '}
					{t(
						'(schaltbar). Wer will, koppelt hier eine Taste an ein Relais und/oder einen beliebigen Datenpunkt. Die Taste und die Geste (kurz, doppelt, lang) gelten für beides.',
					)}
				</p>
				<Switch
					label={t('Tasten sofort auslösen')}
					help={t(
						'Ohne die Wartezeit von etwa einer halben Sekunde. Dafür gibt es nur noch „kurz drücken“, auch in den Datenpunkten button1 und button2 für Skripte.',
					)}
					on={selected.buttonsImmediate === true}
					onChange={on => edit({ buttonsImmediate: on ? true : undefined })}
				/>
				<div className="ns-fields">
					{([1, 2] as const).map(index => {
						const target = `button${index}Target` as const;
						const gesture = `button${index}Gesture` as const;
						const state = `button${index}State` as const;
						return (
							<React.Fragment key={index}>
								<label className="ns-field">
									{t('Taste %s schaltet', index)}
									<select
										value={selected[target]}
										onChange={e => edit({ [target]: e.target.value })}
									>
										<option value="none">{t('nichts (nur Datenpunkt)')}</option>
										<option value="1">{t('Relais 1')}</option>
										<option value="2">{t('Relais 2')}</option>
									</select>
								</label>
								<label className="ns-field">
									{t('bei Taste %s', index)}
									<select
										value={selected.buttonsImmediate ? 'single' : selected[gesture]}
										disabled={selected.buttonsImmediate}
										onChange={e => edit({ [gesture]: e.target.value })}
									>
										<option value="single">{t('kurz drücken')}</option>
										<option value="double">{t('zweimal drücken')}</option>
										<option value="long">{t('lang drücken')}</option>
									</select>
								</label>
								<IdField
									label={t('Taste %s schaltet zusätzlich Datenpunkt (umschalten)', index)}
									value={selected[state]}
									onChange={id => edit({ [state]: id })}
									onPick={props.onPick}
									wide
								/>
							</React.Fragment>
						);
					})}
				</div>
			</div>
			{confirmDialog}
		</>
	);
}
