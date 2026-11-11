import { t } from '../../../src/lib/i18n';
/* eslint-disable jsdoc/require-jsdoc -- self-explanatory types */
import React, { useState } from 'react';
import DialogConfirm from '@iobroker/adapter-react/Dialogs/Confirm';

export interface Question {
	title: string;
	text: string;
	/** text of the button that does it, says what happens: "Löschen" */
	ok: string;
	run: () => void;
}

/**
 * The question before something that cannot be taken back.
 *
 * @returns function that asks, and the dialog to render
 */
export function useConfirm(): [(question: Question) => void, React.JSX.Element | null] {
	const [question, setQuestion] = useState<Question | null>(null);
	const dialog = question && (
		<DialogConfirm
			title={question.title}
			text={question.text}
			ok={question.ok}
			cancel={t('Abbrechen')}
			onClose={ok => {
				setQuestion(null);
				if (ok) {
					question.run();
				}
			}}
		/>
	);
	return [setQuestion, dialog];
}
