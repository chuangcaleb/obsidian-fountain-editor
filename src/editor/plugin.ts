import {type Extension} from '@codemirror/state';
import {
	Decoration,
	type DecorationSet,
	type EditorView,
	type PluginValue,
	ViewPlugin,
	type ViewUpdate,
} from '@codemirror/view';
import {type App, editorInfoField} from 'obsidian';
import {type FountainEditorSettings} from '../settings.js';
import {isFountainFile} from '../tracker.js';
import {buildDecorations} from './decorations.js';

/* ------------------------------------ - ----------------------------------- */

// Every live editor, including embedded ones that are not a MarkdownView
const openEditors = new Set<EditorView>();

// An empty transaction makes each editor re-check its own file
export function refreshEditors() {
	for (const view of openEditors) {
		view.dispatch({});
	}
}

/* ------------------------------------ - ----------------------------------- */

class FountainPlugin implements PluginValue {
	decorations: DecorationSet = Decoration.none;
	private isFountain = false;

	constructor(
		private readonly view: EditorView,
		private readonly app: App,
		private readonly settings: FountainEditorSettings,
	) {
		openEditors.add(view);
		this.checkFile();
		this.build();
	}

	update(update: ViewUpdate) {
		const wasFountain = this.isFountain;
		this.checkFile();

		if (
			update.docChanged
			|| update.viewportChanged
			|| wasFountain !== this.isFountain
		) {
			this.build();
		}
	}

	destroy() {
		openEditors.delete(this.view);
		this.sourceView()?.classList.remove('fountain');
	}

	private sourceView() {
		return this.view.dom.closest('.markdown-source-view');
	}

	private checkFile() {
		const file = this.view.state.field(editorInfoField, false)?.file;
		this.isFountain = Boolean(file && isFountainFile(file, this.app));
		this.sourceView()?.classList.toggle('fountain', this.isFountain);
	}

	private build() {
		this.decorations = this.isFountain
			? buildDecorations(this.view, this.settings)
			: Decoration.none;
	}
}

export function fountainPlugin(
	app: App,
	settings: FountainEditorSettings,
): Extension {
	return ViewPlugin.fromClass(
		class extends FountainPlugin {
			constructor(view: EditorView) {
				super(view, app, settings);
			}
		},
		{decorations: value => value.decorations},
	);
}
