import React from 'react';

/**
 * Frame around a page preview in original size.
 *
 * @param props settings of the element
 * @param props.children the preview
 */
export default function PreviewFrame(props: { children: React.ReactNode }): React.JSX.Element {
	return <div className="ns-canvas ns-preview">{props.children}</div>;
}
