import React from 'react';
import { useFieldId } from './field-id';

/**
 * Switch with a label.
 *
 * @param props settings of the element
 * @param props.label text
 * @param props.on state
 * @param props.onChange handler
 * @param props.help optional small text
 */
export default function Switch(props: {
	label: string;
	on: boolean;
	onChange: (on: boolean) => void;
	help?: string;
}): React.JSX.Element {
	const id = useFieldId();
	return (
		<div className="ns-switchrow">
			<span>
				{props.label}
				{props.help && <small id={`${id}-help`}>{props.help}</small>}
			</span>
			<button
				type="button"
				role="switch"
				aria-checked={props.on}
				aria-label={props.label}
				aria-describedby={props.help ? `${id}-help` : undefined}
				className={`ns-switch${props.on ? ' on' : ''}`}
				onClick={() => props.onChange(!props.on)}
			>
				<span />
			</button>
		</div>
	);
}
