import { t } from '../../../src/lib/i18n';
import React from 'react';
import { useFieldId } from './field-id';

/**
 * Text field for a datapoint id with the button for the datapoint dialog.
 *
 * @param props settings of the element
 * @param props.label text, also names the field and the button
 * @param props.value datapoint
 * @param props.onChange handler, gets the id without spaces around it
 * @param props.onPick opens the dialog
 * @param props.help optional small text
 * @param props.warning optional warning below the field
 * @param props.disabled read-only, without the button
 * @param props.wide spans the whole row of a grid
 */
export default function IdField(props: {
	label: string;
	value: string | undefined;
	onChange: (id: string) => void;
	onPick: (current: string, apply: (id: string) => void) => void;
	help?: string;
	warning?: string;
	disabled?: boolean;
	wide?: boolean;
}): React.JSX.Element {
	const id = useFieldId();
	const value = props.value ?? '';
	const described = [props.help && `${id}-help`, props.warning && `${id}-warn`].filter(Boolean).join(' ');
	return (
		<div
			className="ns-field"
			style={props.wide ? { gridColumn: '1 / -1' } : undefined}
		>
			<label htmlFor={id}>{props.label}</label>
			<div className="ns-pick">
				<input
					id={id}
					value={value}
					placeholder={t('kein Datenpunkt')}
					disabled={props.disabled}
					aria-describedby={described || undefined}
					onChange={e => props.onChange(e.target.value.trim())}
				/>
				{!props.disabled && (
					<button
						type="button"
						className="ns-btn"
						title={t('Datenpunkt wählen')}
						aria-label={t('Datenpunkt wählen: %s', props.label)}
						onClick={() => props.onPick(value, props.onChange)}
					>
						…
					</button>
				)}
			</div>
			{props.help && <small id={`${id}-help`}>{props.help}</small>}
			{props.warning && (
				<small
					id={`${id}-warn`}
					className="ns-warn"
				>
					⚠ {props.warning}
				</small>
			)}
		</div>
	);
}
