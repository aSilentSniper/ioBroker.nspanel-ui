import React from 'react';
import { MAX_BEEPS, NOTICE_LEVELS, type NoticeLevel, type NoticeRule } from '../../../src/lib/notice';
import { useConfirm } from './confirm';
import IdField from './id-field';
import NumberField from './number-field';
import TextField from './text-field';
import Empty from './empty';
import { t } from '../../../src/lib/i18n';

interface Props {
	rules: NoticeRule[];
	onChange: (rules: NoticeRule[]) => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}

const WHEN: { value: NoticeRule['when']; label: string; limit?: boolean }[] = [
	{
		value: 'true',
		get label(): string {
			return t('wird true');
		},
	},
	{
		value: 'false',
		get label(): string {
			return t('wird false');
		},
	},
	{
		value: 'above',
		get label(): string {
			return t('steigt über');
		},
		limit: true,
	},
	{
		value: 'below',
		get label(): string {
			return t('fällt unter');
		},
		limit: true,
	},
	{
		value: 'equal',
		get label(): string {
			return t('wird gleich');
		},
		limit: true,
	},
];

const LEVEL_LABELS: Record<NoticeLevel, string> = {
	get info(): string {
		return t('Hinweis');
	},
	get warn(): string {
		return t('Warnung');
	},
	get alarm(): string {
		return t('Alarm (auch nachts)');
	},
};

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
			<h2>{t('Meldungen')}</h2>
			<p className="ns-hint">
				{t(
					'Eine Meldung legt sich über das Panel, bis jemand OK tippt. Regeln lösen sie aus, sobald ein Datenpunkt die Bedingung erreicht. Skripte schreiben Text oder JSON in panels.&lt;id&gt;.notify, der Summer hängt an panels.&lt;id&gt;.buzzer.',
				)}
			</p>
			{rules.length === 0 && (
				<Empty
					text={t(
						'Noch keine Regel. Eine Regel zeigt eine Meldung am Panel, zum Beispiel „Fenster offen“ oder „Waschmaschine fertig“.',
					)}
					action={t('＋ Erste Regel')}
					onAction={() => onChange([{ id: '', when: 'true', title: 'HINWEIS' }])}
				/>
			)}
			{rules.map((rule, i) => (
				<div
					key={i}
					className="ns-sub ns-fields"
				>
					<IdField
						label={t('Datenpunkt')}
						value={rule.id}
						onChange={id => patch(i, { id })}
						onPick={onPick}
					/>
					<label className="ns-field">
						{t('Wenn er')}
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
							{t('Wert')}
							<input
								value={rule.value ?? ''}
								onChange={e => patch(i, { value: e.target.value })}
							/>
						</label>
					)}
					<TextField
						label={t('Titel')}
						value={rule.title}
						limit={18}
						hard
						onChange={title => patch(i, { title })}
					/>
					<TextField
						label={t('Text')}
						value={rule.text}
						limit={120}
						hard
						onChange={text => patch(i, { text })}
					/>
					<label className="ns-field">
						{t('Stufe')}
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
						{t('Pieptöne')}
						<NumberField
							value={rule.beep ?? 0}
							min={0}
							max={MAX_BEEPS}
							integer
							onCommit={value => patch(i, { beep: value ?? 0 })}
						/>
					</label>
					<div className="ns-field-action">
						<button
							type="button"
							className="ns-btn danger"
							onClick={() =>
								confirm({
									title: t('Regel „%s“ löschen?', rule.title),
									text: t('Das Panel zeigt diese Meldung dann nicht mehr.'),
									ok: t('Löschen'),
									run: () => onChange(rules.filter((_, j) => j !== i)),
								})
							}
						>
							{t('Regel löschen')}
						</button>
					</div>
				</div>
			))}
			{rules.length > 0 && (
				<button
					type="button"
					className="ns-btn"
					onClick={() => onChange([...rules, { id: '', when: 'true', title: 'HINWEIS' }])}
				>
					{t('＋ Regel')}
				</button>
			)}
			{confirmDialog}
		</div>
	);
}
