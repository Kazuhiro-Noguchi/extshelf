import * as vscode from 'vscode';
import { EXTSHELF_EXTENSION_ID } from './shelfConstants';

export function isInstalledExtension(extension: vscode.Extension<unknown>): boolean {
	// Treat non-builtin extensions as user-installed extensions.
	return extension.packageJSON?.isBuiltin !== true;
}

export function listUserInstalledExtensions(): vscode.Extension<unknown>[] {
	return vscode.extensions.all
		.filter(isInstalledExtension)
		.filter(extension => extension.id.toLowerCase() !== EXTSHELF_EXTENSION_ID);
}

export function getExtensionById(extensionId: string): vscode.Extension<unknown> | undefined {
	const normalizedId = extensionId.toLowerCase();
	return vscode.extensions.all.find(extension => extension.id.toLowerCase() === normalizedId);
}

export function getExtensionLabel(extension: vscode.Extension<unknown>): string {
	return extension.packageJSON?.displayName ?? extension.packageJSON?.name ?? extension.id;
}

export function getExtensionPublisher(extension: vscode.Extension<unknown> | undefined, extensionId: string): string {
	const publisher = extension?.packageJSON?.publisher;
	if (typeof publisher === 'string' && publisher.trim().length > 0) {
		return publisher;
	}

	const separatorIndex = extensionId.indexOf('.');
	if (separatorIndex > 0) {
		return extensionId.slice(0, separatorIndex);
	}

	return extensionId;
}

export function getTreeItemIcon(extension: vscode.Extension<unknown> | undefined): vscode.Uri | vscode.ThemeIcon {
	const iconRelativePath = extension?.packageJSON?.icon;
	if (extension && typeof iconRelativePath === 'string' && iconRelativePath.trim().length > 0) {
		return vscode.Uri.joinPath(extension.extensionUri, iconRelativePath);
	}

	return new vscode.ThemeIcon('extensions');
}

export async function pickExtension(usedExtensionIds: Set<string>): Promise<vscode.Extension<unknown> | undefined> {
	const picks = listUserInstalledExtensions()
		.sort((left, right) => getExtensionLabel(left).localeCompare(getExtensionLabel(right)))
		.map(extension => ({
			label: getExtensionLabel(extension),
			description: extension.id,
			detail: extension.packageJSON?.version ? `v${extension.packageJSON.version}` : undefined,
			picked: false,
			alwaysShow: true,
			extension,
		}));

	if (picks.length === 0) {
		vscode.window.showInformationMessage(vscode.l10n.t('No extensions are available to add.'));
		return undefined;
	}

	return vscode.window.showQuickPick(
		picks.filter(pick => !usedExtensionIds.has(pick.extension.id.toLowerCase())),
		{ placeHolder: vscode.l10n.t('Select an installed extension to add to the folder') },
	).then(selection => selection?.extension);
}
