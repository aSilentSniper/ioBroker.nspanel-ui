import React from 'react';
import { NOTICE_LEVELS, type NoticeLevel, type NoticeRule } from '../../../src/lib/notice';
import { useConfirm } from './confirm';

interface Props {
	rules: NoticeRule[];
	onChange: (rules: NoticeRule[]) => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}

const WHEN: { value: NoticeRule['when']; label: string; limit?: boolean }[] = [
	{ value: 'true', label: 'wird true' },
	{ value: 'false', label: 'wird false' },
	{ value: 'above', label: 'steigt über', limit: true },
	{ value: 'below', label: 'fällt unter', limit: true },
	{ value: 'equal', label: 'wird gleich', limit: true },
];

const LEVEL_LABELS: Record<NoticeLevel, string> = { info: 'Hinweis', warn: 'Warnung', alarm: 'Alarm (auch nachts)' };

/**
 * Datapoints that put a notice on the panel.
 *
 * @param props rules and change handlers
 */
export default function NoticeEditor(props: Props): React.JSX.Element {
	const { rules, onChange, onPick } = props;
	const [confirm, confirmDialog] = useConfirm();
	const patch = (index: number, changes: Partial<NoticeRule>): void =>
		onChange(rules.map((rule, i) => (i === index ? { ...rule, ...changes } : rule)));
	return (
		<div className="ns-card">
			<h2>Meldungen</h2>
			<p className="ns-hint">
				Eine Meldung legt sich über das Panel, bis jemand OK tippt. Regeln lösen sie aus, sobald ein Datenpunkt
				die Bedingung erreicht. Skripte schreiben Text oder JSON in panels.&lt;id&gt;.notify, der Summer hängt
				an panels.&lt;id&gt;.buzzer.
			</p>
			{rules.map((rule, i) => (
				<div
					key={i}
					className="ns-grid"
				>
					<div className="ns-field">
						Datenpunkt
						<div className="ns-pick">
							<input
								value={rule.id}
								placeholder="kein Datenpunkt"
								onChange={e => patch(i, { id: e.target.value })}
							/>
							<button
								type="button"
								className="ns-btn"
								onClick={() => onPick(rule.id, id => patch(i, { id }))}
							>
								…
							</button>
						</div>
					</div>
					<label className="ns-field">
						Wenn er
						<select
							value={rule.when}
							onChange={e => patch(i, { when: e.target.value as NoticeRule['when'] })}
						>
							{WHEN.map(entry => (
								<option
									key={entry.value}
									value={entry.value}
								>
									{entry.label}
								</option>
							))}
						</select>
					</label>
					{WHEN.find(entry => entry.value === rule.when)?.limit && (
						<label className="ns-field">
							Wert
							<input
								value={rule.value ?? ''}
								onChange={e => patch(i, { value: e.target.value })}
							/>
						</label>
					)}
					<label className="ns-field">
						Titel
						<input
							value={rule.title}
							maxLength={18}
							onChange={e => patch(i, { title: e.target.value })}
						/>
					</label>
					<label className="ns-field">
						Text
						<input
							value={rule.text ?? ''}
							maxLength={120}
							onChange={e => patch(i, { text: e.target.value })}
						/>
					</label>
					<label className="ns-field">
						Stufe
						<select
							value={rule.level ?? 'info'}
							onChange={e => patch(i, { level: e.target.value as NoticeLevel })}
						>
							{NOTICE_LEVELS.map(level => (
								<option
									key={level}
									value={level}
								>
									{LEVEL_LABELS[level]}
								</option>
							))}
						</select>
					</label>
					<label className="ns-field">
						Pieptöne
						<input
							type="number"
							min={0}
							max={9}
							value={rule.beep ?? 0}
							onChange={e => patch(i, { beep: Math.max(0, Number(e.target.value) || 0) })}
						/>
					</label>
					<div className="ns-field-action">
						<button
							type="button"
							className="ns-btn danger"
							onClick={() =>
								confirm({
									title: `Regel „${rule.title}“ entfernen?`,
									text: 'Das Panel zeigt diese Meldung dann nicht mehr.',
									ok: 'Entfernen',
									run: () => onChange(rules.filter((_, j) => j !== i)),
								})
							}
						>
							Entfernen
						</button>
					</div>
				</div>
			))}
			<button
				type="button"
				className="ns-btn"
				onClick={() => onChange([...rules, { id: '', when: 'true', title: 'HINWEIS' }])}
			>
				＋ Regel
			</button>
			{confirmDialog}
		</div>
	);
}
