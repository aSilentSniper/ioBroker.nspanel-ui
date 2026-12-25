import React from 'react';

/**
 * A few choices next to each other, one of them is on.
 *
 * @param props settings of the element
 * @param props.label name for screen readers
 * @param props.value chosen one
 * @param props.options value and text
 * @param props.onChange handler
 */
export default function Segments<Value extends string>(props: {
	label: string;
	value: Value;
	options: [value: Value, text: string][];
	onChange: (value: Value) => void;
}): React.JSX.Element {
	return (
		<div
			className="ns-segments"
			role="group"
			aria-label={props.label}
		>
			{props.options.map(([value, text]) => (
				<button
					key={value}
					type="button"
					aria-pressed={value === props.value}
					className={value === props.value ? 'on' : ''}
					onClick={() => props.onChange(value)}
				>
					{text}
				</button>
			))}
		</div>
	);
}
