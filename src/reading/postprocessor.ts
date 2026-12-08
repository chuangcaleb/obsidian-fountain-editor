import {
	type App,
	type MarkdownPostProcessor,
	MarkdownView,
	TFile,
} from 'obsidian';
import {TOKEN_NAMES as n} from '../editor/consts.js';
import {type FountainState} from '../editor/interface.js';
import {getLineFormat} from '../editor/tokenizer.js';
import {type FountainEditorSettings} from '../settings.js';
import {isFountainFile} from '../tracker.js';

type LineTokens = Array<string | null>;

function tokenizeLines(
	lines: string[],
	settings: FountainEditorSettings,
): LineTokens {
	const state: FountainState = {
		inDialogue: false,
		inBoneyard: false,
		inCommentBlock: false,
	};

	return lines.map((line, i) =>
		getLineFormat(
			line,
			state,
			{
				afterEmptyLine: i > 0 && lines[i - 1] === '',
				beforeEmptyLine: lines[i + 1] === '',
				isLastLine: i === lines.length - 1,
			},
			settings,
		));
}

// Obsidian renders each source line of a paragraph as inline nodes separated by <br>
function splitOnLineBreaks(p: HTMLElement): ChildNode[][] {
	let current: ChildNode[] = [];
	const groups = [current];
	for (const node of Array.from(p.childNodes)) {
		if (node.nodeName === 'BR') {
			current = [];
			groups.push(current);
		} else {
			current.push(node);
		}
	}

	return groups;
}

function asText(node: ChildNode | undefined): Text | undefined {
	return node?.nodeType === Node.TEXT_NODE ? (node as Text) : undefined;
}

const LEADING_MARKERS: Record<string, RegExp | undefined> = {
	[n.action]: /^\s*!/u,
	[n.sceneHeading]: /^\s*\./u,
	[n.lyrics]: /^\s*~/u,
	[n.character]: /^\s*@/u,
	[n.synopsis]: /^\s*= ?/u,
};

const BONEYARD_TOKENS = new Set<string>([
	n.boneyard,
	n.fBoneyardStart,
	n.fBoneyardEnd,
]);

// Reading Mode has no cursor to reveal syntax characters, so remove them
function trimMarkers(nodes: ChildNode[], token: string | null) {
	if (token === n.pageBreak) {
		// The `===` is drawn as a rule by CSS
		nodes.length = 0;
		return;
	}

	const first = asText(nodes[0]);
	const last = asText(nodes[nodes.length - 1]);

	const leading = token ? LEADING_MARKERS[token] : undefined;
	if (leading && first) {
		first.data = first.data.replace(leading, '');
	}

	if (token === n.centered && last) {
		last.data = last.data.replace(/\s*<\s*$/u, '');
	}

	if (token === n.character && last) {
		const start = last.data.search(/\(.*\)\s*$/u);
		if (start !== -1) {
			const extension = last.ownerDocument.createElement('span');
			extension.className = 'fountain-character-extension';
			extension.append(last.splitText(start));
			nodes.push(extension);
		}
	}
}

// Applies line tokens to one rendered block.
// `holder` is the section wrapper (Reading Mode) or the block itself (PDF export).
function formatBlock(holder: HTMLElement, tokens: LineTokens) {
	// Boneyard is not printed. This also covers headings, lists, etc. inside one.
	if (tokens.some(Boolean) && tokens.every(t => !t || BONEYARD_TOKENS.has(t))) {
		holder.classList.add('fountain-boneyard-block');
		return;
	}

	const quoteP = holder.matches('blockquote')
		? holder.querySelector<HTMLElement>(':scope > p')
		: holder.querySelector<HTMLElement>(':scope > blockquote > p');
	const p = holder.matches('p')
		? holder
		: (holder.querySelector<HTMLElement>(':scope > p') ?? quoteP);
	if (!p) {
		return;
	}

	const groups = splitOnLineBreaks(p);
	let target = holder;

	if (p === quoteP) {
		// Obsidian renders `> centered <` and `> TRANSITION` as blockquotes.
		// Unwrap only when every line is one of those; otherwise it is a real blockquote.
		const isFountain
			= groups.length === tokens.length
				&& tokens.every(t => t === n.centered || t === n.transition);
		if (!isFountain) {
			return;
		}

		const quote = p.parentElement;
		quote?.replaceWith(p);
		if (quote === holder) {
			target = p;
		}
	}

	target.classList.add('fountain-reading');
	if (groups.length !== tokens.length) {
		// Rendered lines do not map 1:1 to source lines; leave the paragraph untouched
		target.dataset.fountainMismatch = `${groups.length}/${tokens.length}`;
		return;
	}

	p.replaceChildren(...groups.map((nodes, i) => {
		const span = p.ownerDocument.createElement('span');
		const token = tokens[i];
		span.className = token ? `fountain-line fountain-${token}` : 'fountain-line';
		trimMarkers(nodes, token);
		span.append(...nodes);
		return span;
	}));
}

const SECTION_TYPE_BY_TAG: Record<string, string | undefined> = {
	P: 'paragraph',
	BLOCKQUOTE: 'blockquote',
	H1: 'heading',
	H2: 'heading',
	H3: 'heading',
	H4: 'heading',
	H5: 'heading',
	H6: 'heading',
	UL: 'list',
	OL: 'list',
	PRE: 'code',
	HR: 'thematicBreak',
	TABLE: 'table',
};

function sectionTypeOf(block: Element): string | undefined {
	if (block.classList.contains('callout')) {
		return 'callout';
	}

	if (block.classList.contains('frontmatter')) {
		return undefined;
	}

	return SECTION_TYPE_BY_TAG[block.tagName];
}

// PDF export gives the whole document in one element and no section info,
// so pair the rendered blocks with the metadata cache sections, in order.
async function formatExport(
	root: HTMLElement,
	file: TFile,
	app: App,
	settings: FountainEditorSettings,
) {
	const sections = (app.metadataCache.getFileCache(file)?.sections ?? []).filter(s => KNOWN_SECTION_TYPES.has(s.type));

	const holders: HTMLElement[] = [];
	const types: string[] = [];
	for (const child of Array.from(root.children) as HTMLElement[]) {
		// Each source block is wrapped in a div. A bare element (the note title) has no source.
		const isWrapper = child.tagName === 'DIV' && child.children.length === 1;
		const type = isWrapper ? sectionTypeOf(child.children[0]) : undefined;
		if (type) {
			holders.push(child);
			types.push(type);
		}
	}

	// Fail closed: a wrong pairing would put the wrong format on a line
	if (
		holders.length !== sections.length
		|| types.some((type, i) => type !== sections[i].type)
	) {
		console.warn('[fountain] export: rendered blocks do not match sections', JSON.stringify({
			blocks: types,
			sections: sections.map(s => s.type),
			children: Array.from(root.children).map(c => `${c.tagName}.${c.className}>${c.children[0]?.tagName ?? ''}`),
		}));
		return;
	}

	const view = app.workspace.getActiveViewOfType(MarkdownView);
	const text = view?.file === file ? view.getViewData() : await app.vault.cachedRead(file);
	const tokens = tokenizeLines(text.split(/\r?\n/u), settings);

	for (const [i, holder] of holders.entries()) {
		const {start, end} = sections[i].position;
		formatBlock(holder, tokens.slice(start.line, end.line + 1));
	}
}

const KNOWN_SECTION_TYPES = new Set<string>([
	...Object.values(SECTION_TYPE_BY_TAG) as string[],
	'callout',
]);

export function fountainPostProcessor(
	app: App,
	settings: FountainEditorSettings,
): MarkdownPostProcessor {
	// The processor runs once per section, but tokens depend on the whole document
	let cache: {text: string; tokens: LineTokens} | undefined;

	return (el, ctx) => {
		const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
		if (!(file instanceof TFile) || !isFountainFile(file, app)) {
			return;
		}

		const info = ctx.getSectionInfo(el);
		if (!info) {
			if (el.parentElement?.classList.contains('print')) {
				return formatExport(el, file, app, settings);
			}

			return;
		}

		if (cache?.text !== info.text) {
			cache = {
				text: info.text,
				tokens: tokenizeLines(info.text.split('\n'), settings),
			};
		}

		formatBlock(el, cache.tokens.slice(info.lineStart, info.lineEnd + 1));
	};
}
