import { t } from '../../../src/lib/i18n';
import React, { useState } from 'react';
import { useFieldId } from './field-id';

/**
 * Several datapoints: each one a chip, new ones are typed in or taken from the datapoint dialog.
 *
 * @param props settings of the element
 * @param props.label text, also names the field and the button
 * @param props.values datapoints
 * @param props.onChange gets the new list
 * @param props.onPick opens the dialog
 */
export default function IdListField(props: {
	label: string;
	values: string[];
	onChange: (ids: string[]) => void;
	onPick: (current: string, apply: (id: string) => void) => void;
}): React.JSX.Element {
	const { label, values, onChange } = props;
	const field = useFieldId();
	const [text, setText] = useState('');
	const add = (raw: string): void => {
		const id = raw.trim();
		if (id && !values.includes(id)) {
			onChange([...values, id]);
		}
		setText('');
	};
	return (
		<div className="ns-field">
			<label htmlFor={field}>{label}</label>
			{values.length > 0 && (
				<div className="ns-chips">
					{values.map(id => (
						<span
							key={id}
							className="ns-chip"
							title={id}
						>
							<span>{id}</span>
							<button
								type="button"
								title={t('Entfernen')}
								aria-label={t('%s entfernen', id)}
								onClick={() => onChange(values.filter(entry => entry !== id))}
							>
								×
							</button>
						</span>
					))}
				</div>
			)}
			<div className="ns-pick">
				<input
					id={field}
					value={text}
					placeholder={values.length > 0 ? t('weiterer Datenpunkt') : t('kein Datenpunkt')}
					onChange={e => setText(e.target.value)}
					onKeyDown={e => {
						if (e.key === 'Enter') {
							e.preventDefault();
							add(text);
						}
					}}
					// leaving the field counts too, so nothing typed gets lost
					onBlur={() => add(text)}
				/>
				<button
					type="button"
					className="ns-btn"
					title={t('Datenpunkt wählen')}
					aria-label={t('Datenpunkt wählen: %s', label)}
					onClick={() => props.onPick('', add)}
				>
					…
				</button>
			</div>
		</div>
	);
}
