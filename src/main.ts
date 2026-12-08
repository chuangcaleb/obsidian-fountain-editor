import {Plugin} from 'obsidian';
import {fountainPlugin, refreshEditors} from './editor/plugin.js';
import {
	DEFAULT_SETTINGS,
	type FountainEditorSettings,
	FountainEditorSettingTab,
	setFixThemeState,
} from './settings.js';

export default class FountainPlugin extends Plugin {
	settings: FountainEditorSettings = DEFAULT_SETTINGS;

	async onload() {
		/* ---------------------------- settings -------------------------------- */

		await this.loadSettings();
		this.addSettingTab(new FountainEditorSettingTab(this.app, this));

		// Apply the classname on load if the setting is enabled
		if (this.settings.fixMinimal) {
			setFixThemeState.add();
		}

		/* ------------------------ editor extension ---------------------------- */

		// this.registerEditorExtension(fountainPlugin);
		this.registerEditorExtension(fountainPlugin(this.app, this.settings));

		// Each editor decides for its own file; these events only tell them to re-check
		this.registerEvent(this.app.workspace.on('active-leaf-change', refreshEditors));
		this.registerEvent(this.app.workspace.on('file-open', refreshEditors));
		this.registerEvent(this.app.metadataCache.on('changed', refreshEditors));
	}

	async loadSettings() {
		this.settings = {
			...DEFAULT_SETTINGS,
			...((await this.loadData()) as FountainEditorSettings),
		};
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	onunload() {
		// Remove the classname when the plugin is unloaded
		setFixThemeState.remove();
	}
}
