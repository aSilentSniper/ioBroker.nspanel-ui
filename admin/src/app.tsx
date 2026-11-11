/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { type Theme, type StyleRules, withStyles } from '@material-ui/core/styles';

import GenericApp from '@iobroker/adapter-react/GenericApp';
import { setLanguage } from '../../src/lib/i18n';
import Settings from './components/settings';

// the language GenericApp read from the system settings (the import resolves to the i18n folder next to it)
const I18n: { getLanguage: () => string } = require('@iobroker/adapter-react/i18n').default;
import type { GenericAppProps, GenericAppSettings } from '@iobroker/adapter-react/types';

const styles = (_theme: Theme): StyleRules => ({
	root: {},
});

class App extends GenericApp {
	constructor(props: GenericAppProps) {
		const extendedProps: GenericAppSettings = {
			...props,
			encryptedFields: ['mqttPassword', 'wifiPasswords', 'pinCode'],
			translations: {
				en: require('./i18n/en.json'),
				de: require('./i18n/de.json'),
				ru: require('./i18n/ru.json'),
				pt: require('./i18n/pt.json'),
				nl: require('./i18n/nl.json'),
				fr: require('./i18n/fr.json'),
				it: require('./i18n/it.json'),
				es: require('./i18n/es.json'),
				pl: require('./i18n/pl.json'),
				'zh-cn': require('./i18n/zh-cn.json'),
			},
		};
		super(props, extendedProps);
	}

	/**
	 * Changes several settings one after the other. Each change waits for the previous one to be stored,
	 * otherwise quick successive changes overwrite each other.
	 *
	 * @param entries pairs of setting name and new value
	 */
	updateMany(entries: [string, any][]): void {
		const [first, ...rest] = entries;
		if (!first) {
			return;
		}
		const [attr, value] = first;
		if (JSON.stringify(this.state.native[attr]) === JSON.stringify(value)) {
			this.updateMany(rest);
			return;
		}
		this.updateNativeValue(attr, value, () => this.updateMany(rest));
	}

	onConnectionReady(): void {
		// executed when connection is ready
	}

	/**
	 * Settings as last saved, readable. GenericApp keeps the saved ones with encrypted secrets, so every
	 * password would count as changed; this copy is taken from what the admin showed when saving worked.
	 */
	private savedPlain: Record<string, any> | undefined;

	componentDidUpdate(_props: unknown, previous: { changed?: boolean }): void {
		if (previous.changed && !this.state.changed) {
			this.savedPlain = JSON.parse(JSON.stringify(this.state.native));
		}
	}

	render(): React.JSX.Element {
		if (!this.state.loaded) {
			return super.render();
		}
		// texts of the admin and its previews follow the language of ioBroker
		setLanguage(I18n.getLanguage());

		return (
			<div className="App">
				<Settings
					native={this.state.native}
					// nothing unsaved while ioBroker says so; otherwise compare with the readable saved settings
					saved={this.state.changed ? (this.savedPlain ?? this.savedNative) : this.state.native}
					onChange={(attr, value) => this.updateNativeValue(attr, value)}
					onChangeMany={entries => this.updateMany(entries)}
					socket={this.socket}
					adapterName={this.adapterName}
					instance={this.instance}
					themeName={this.state.themeName}
					themeType={this.state.themeType}
				/>
				{this.renderError()}
				{this.renderToast()}
				{this.renderSaveCloseButtons()}
			</div>
		);
	}
}

export default withStyles(styles)(App);
