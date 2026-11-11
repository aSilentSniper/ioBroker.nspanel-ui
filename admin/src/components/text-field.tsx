import { t } from '../../../src/lib/i18n';
import React from 'react';
import { useFieldId } from './field-id';

/**
 * Text field for a text that shows on the panel, with the number of letters that fit.
 * A hard limit stops typing at the limit; otherwise a warning says that the panel cuts off the rest.
 *
 * @param props settings of the element
 * @param props.label text
 * @param props.value current text
 * @param props.onChange handler
 * @param props.limit letters that fit on the panel
 * @param props.hard typing stops at the limit
 * @param props.help optional small text
 * @param props.placeholder text when empty
 * @param props.warning optional other warning below the field
 */
export default function TextField(props: {
	label: string;
	value: string | undefined;
	onChange: (text: string) => void;
	limit: number;
	hard?: boolean;
	help?: string;
	placeholder?: string;
	warning?: string;
}): React.JSX.Element {
	const id = useFieldId();
	const value = props.value ?? '';
	const tooLong = !props.hard && value.length > props.limit;
	return (
		<div className="ns-field">
			<label htmlFor={id}>{props.label}</label>
			<input
				id={id}
				value={value}
				maxLength={props.hard ? props.limit : undefined}
				placeholder={props.placeholder}
				aria-describedby={`${id}-count`}
				aria-invalid={tooLong || undefined}
				onChange={e => props.onChange(e.target.value)}
			/>
			<small className="ns-count-row">
				<span>{props.help}</span>
				<span
					id={`${id}-count`}
					className={`ns-count${tooLong ? ' over' : ''}`}
				>
					{value.length}/{props.limit}
				</span>
			</small>
			{tooLong && (
				<small className="ns-warn">
					{t('⚠ Zu lang, auf dem Panel steht nur „')}
					{value.slice(0, props.limit).trimEnd()}“.
				</small>
			)}
			{props.warning && <small className="ns-warn">⚠ {props.warning}</small>}
		</div>
	);
}
