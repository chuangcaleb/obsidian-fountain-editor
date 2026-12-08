import { type Plugin, type TFile } from 'obsidian';

export function isFountainFile(file: TFile, app: Plugin['app']): boolean {
	if (file.extension === 'fountain' || file.basename.endsWith('.fountain')) {
		return true;
	}

	const metadata = app.metadataCache.getFileCache(file);
	if (metadata?.frontmatter?.tags) {
		const tags = metadata.frontmatter.tags as string[];
		if (tags.includes('fountain')) {
			return true;
		}
	}

	if (metadata?.frontmatter?.cssclasses) {
		const cssclasses = metadata.frontmatter.cssclasses as string[];
		if (cssclasses.includes('fountain')) {
			return true;
		}
	}

	return false;
}
