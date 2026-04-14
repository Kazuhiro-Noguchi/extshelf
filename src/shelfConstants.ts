import * as vscode from 'vscode';

export const EXTSHELF_EXTENSION_ID = 'extshelf';
export const UNCATEGORIZED_FOLDER_ID = '__extshelf_other__';
export const TREE_MIME_TYPE = 'application/vnd.code.tree.extshelf.view';
export const MARKETPLACE_QUERY_FLAGS = 65655;

export function getUncategorizedFolderName(): string {
	return vscode.l10n.t('Uncategorized');
}
