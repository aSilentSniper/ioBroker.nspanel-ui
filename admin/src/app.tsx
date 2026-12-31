/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';

import { GenericApp, I18n, type GenericAppProps, type GenericAppSettings } from '@iobroker/adapter-react-v5';
import { setLanguage } from '../../src/lib/i18n';
import Settings from './components/settings';

class App extends GenericApp {
	constructor(props: GenericAppProps) {
		const extendedProps: GenericAppSettings = {
			...props,
			// no encryptedFields: GenericApp takes the secrets from encryptedNative in io-package.json;
			// naming them here too decrypts them twice on load and stores them readable on save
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
	 * Settings as last saved, readable: taken when they are loaded and again whenever saving worked.
	 * GenericApp keeps its own copy private.
	 */
	private savedPlain: Record<string, any> | undefined;

	componentDidUpdate(_props: unknown, previous: { changed?: boolean; loaded?: boolean }): void {
		if ((!previous.loaded && this.state.loaded) || (previous.changed && !this.state.changed)) {
			this.savedPlain = JSON.parse(JSON.stringify(this.state.native));
		}
	}

	render(): React.JSX.Element {
		if (!this.state.loaded) {
			// the logo stays where the admin and the HTML page showed it
			return (
				<div className={`ns ns-loading${this.state.themeType === 'dark' ? ' dark' : ''}`}>
					<img
						src="nspanel-ui.svg"
						alt=""
					/>
				</div>
			);
		}
		// texts of the admin and its previews follow the language of ioBroker
		setLanguage(I18n.getLanguage());

		return (
			<div className="App">
				<Settings
					native={this.state.native}
					// nothing unsaved while ioBroker says so; otherwise compare with the readable saved settings
					saved={this.state.changed ? (this.savedPlain ?? this.state.native) : this.state.native}
					onChange={(attr, value) => this.updateNativeValue(attr, value)}
					onChangeMany={entries => this.updateMany(entries)}
					socket={this.socket}
					adapterName={this.adapterName}
					instance={this.instance}
					themeName={this.state.themeName}
					themeType={this.state.themeType}
					theme={this.state.theme}
				/>
				{this.renderError()}
				{this.renderToast()}
				{this.renderSaveCloseButtons()}
			</div>
		);
	}
}

export default App;
