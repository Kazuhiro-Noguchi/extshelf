import * as vscode from 'vscode';
import {
	addExtensionToFolder,
	addFolder,
	normalizeShelfState,
	removeExtensionFromFolder,
	removeFolder,
	pruneUnavailableExtensions,
	SHELF_STATE_KEY,
	type ShelfState,
} from './shelfState';
import { UNCATEGORIZED_FOLDER_ID, getUncategorizedFolderName } from './shelfConstants';
import {
	getExtensionById,
	listUserInstalledExtensions,
	pickExtension,
} from './extensionCatalog';
import { fetchLatestMarketplaceVersion } from './marketplace';
import { ShelfTreeDataProvider } from './shelfTreeDataProvider';
import type {
	DraggedExtensionNode,
	ExtensionUpdateInfo,
	ShelfNode,
} from './shelfTreeTypes';
import {
	compareVersions,
	normalizeInstalledVersionForUpdateCheck,
} from './versionUtils';

function hasFolderNameConflict(state: ShelfState, folderName: string, excludedFolderId?: string): boolean {
	const normalized = folderName.trim();
	return state.folders.some(folder => (
		folder.id !== excludedFolderId
		&& folder.name.localeCompare(normalized, undefined, { sensitivity: 'accent' }) === 0
	));
}

function createFolderNameValidator(state: ShelfState, excludedFolderId?: string): (value: string) => string | undefined {
	return (value: string): string | undefined => {
		if (!value.trim()) {
			return vscode.l10n.t('Folder name is required.');
		}

		if (hasFolderNameConflict(state, value, excludedFolderId)) {
			return vscode.l10n.t('A folder with the same name already exists.');
		}

		return undefined;
	};
}

function getSortableExtensionName(extensionId: string): string {
	const extension = getExtensionById(extensionId);
	return extension?.packageJSON?.displayName
		?? extension?.packageJSON?.name
		?? extensionId;
}

function sortFolderExtensionsByName(state: ShelfState, folderId: string): ShelfState {
	let changed = false;

	const folders = state.folders.map(folder => {
		if (folder.id !== folderId || folder.extensionIds.length <= 1) {
			return folder;
		}

		const sortedExtensionIds = [...folder.extensionIds].sort((leftId, rightId) => {
			const leftName = getSortableExtensionName(leftId);
			const rightName = getSortableExtensionName(rightId);
			return leftName.localeCompare(rightName, undefined, { sensitivity: 'base' });
		});

		const folderChanged = sortedExtensionIds.some((extensionId, index) => extensionId !== folder.extensionIds[index]);
		if (!folderChanged) {
			return folder;
		}

		changed = true;
		return {
			...folder,
			extensionIds: sortedExtensionIds,
		};
	});

	if (!changed) {
		return state;
	}

	return { folders };
}

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {
	context.globalState.setKeysForSync([SHELF_STATE_KEY]);
	const latestMarketplaceVersions = new Map<string, string>();

	let state = normalizeShelfState(context.globalState.get<Partial<ShelfState>>(SHELF_STATE_KEY));
	let isUpdateCheckRunning = false;
	let provider: ShelfTreeDataProvider;

	const persistState = async (nextState: ShelfState): Promise<void> => {
		state = normalizeShelfState(nextState);
		await context.globalState.update(SHELF_STATE_KEY, state);
		provider.refresh();
	};

	const getUpdateInfo = (extensionId: string, installedVersion: string | undefined): ExtensionUpdateInfo | undefined => {
		if (!installedVersion) {
			return undefined;
		}

		const latestVersion = latestMarketplaceVersions.get(extensionId.toLowerCase());
		if (!latestVersion) {
			return undefined;
		}

		const normalizedInstalledVersion = normalizeInstalledVersionForUpdateCheck(installedVersion);
		if (compareVersions(latestVersion, normalizedInstalledVersion) <= 0) {
			return undefined;
		}

		return { latestVersion };
	};

	const checkExtensionUpdates = async (showResultMessage: boolean): Promise<void> => {
		if (isUpdateCheckRunning) {
			return;
		}

		isUpdateCheckRunning = true;
		try {
			const installedExtensions = listUserInstalledExtensions();

			latestMarketplaceVersions.clear();

			await Promise.all(
				installedExtensions.map(async extension => {
					const latestVersion = await fetchLatestMarketplaceVersion(
						extension.id.toLowerCase(),
						extension.packageJSON?.version,
					);
					if (latestVersion) {
						latestMarketplaceVersions.set(extension.id.toLowerCase(), latestVersion);
					}
				}),
			);

			provider.refresh();

			if (showResultMessage) {
				const updateCount = installedExtensions.filter(extension => {
					const latestVersion = latestMarketplaceVersions.get(extension.id.toLowerCase());
					const installedVersion = extension.packageJSON?.version;
					if (!latestVersion || !installedVersion) {
						return false;
					}

					const normalizedInstalledVersion = normalizeInstalledVersionForUpdateCheck(installedVersion);
					return compareVersions(latestVersion, normalizedInstalledVersion) > 0;
				}).length;

				if (updateCount > 0) {
					vscode.window.showInformationMessage(
						vscode.l10n.t('{0} extension update{1} found.', updateCount, updateCount === 1 ? '' : 's'),
					);
				} else {
					vscode.window.showInformationMessage(vscode.l10n.t('No extension updates found.'));
				}
			}
		} catch {
			if (showResultMessage) {
				vscode.window.showWarningMessage(vscode.l10n.t('Extension update check failed. Try again later.'));
			}
		} finally {
			isUpdateCheckRunning = false;
		}
	};

	const syncInstalledExtensionsWithShelf = async (): Promise<void> => {
		const installedExtensionIds = new Set(
			listUserInstalledExtensions().map(extension => extension.id.toLowerCase()),
		);
		const prunedState = pruneUnavailableExtensions(state, installedExtensionIds);
		if (prunedState !== state) {
			await persistState(prunedState);
			return;
		}

		provider.refresh();
	};

	const refreshInstalledExtensions = async (showResultMessage: boolean): Promise<void> => {
		await syncInstalledExtensionsWithShelf();
		await checkExtensionUpdates(showResultMessage);
		provider.refresh();
	};

	const moveExtensionNode = async (dragged: DraggedExtensionNode, targetFolderId: string): Promise<void> => {
		if (dragged.sourceFolderId === targetFolderId) {
			return;
		}

		if (targetFolderId === UNCATEGORIZED_FOLDER_ID) {
			if (!dragged.canRemove || dragged.sourceFolderId === UNCATEGORIZED_FOLDER_ID) {
				return;
			}

			await persistState(removeExtensionFromFolder(state, dragged.sourceFolderId, dragged.extensionId));
			return;
		}

		let nextState = addExtensionToFolder(state, targetFolderId, dragged.extensionId);
		nextState = sortFolderExtensionsByName(nextState, targetFolderId);
		if (dragged.canRemove && dragged.sourceFolderId !== UNCATEGORIZED_FOLDER_ID) {
			nextState = removeExtensionFromFolder(nextState, dragged.sourceFolderId, dragged.extensionId);
		}

		await persistState(nextState);
	};

	provider = new ShelfTreeDataProvider(
		() => state,
		extensionId => getExtensionById(extensionId),
		getUpdateInfo,
		moveExtensionNode,
	);

	context.subscriptions.push(
		vscode.extensions.onDidChange(() => {
			void syncInstalledExtensionsWithShelf();
		}),
		vscode.window.createTreeView('extshelf.view', {
			treeDataProvider: provider,
			dragAndDropController: provider,
			showCollapseAll: true,
		}),
		vscode.commands.registerCommand('extshelf.checkForExtensionUpdates', async () => {
			await vscode.window.withProgress(
				{
					location: vscode.ProgressLocation.Window,
					title: vscode.l10n.t('Refreshing extension list and updates...'),
				},
				() => refreshInstalledExtensions(true),
			);
		}),
		vscode.commands.registerCommand('extshelf.createFolder', async () => {
			const folderName = await vscode.window.showInputBox({
				prompt: vscode.l10n.t('Enter a folder name'),
				validateInput: createFolderNameValidator(state),
			});

			if (!folderName) {
				return;
			}

			await persistState(addFolder(state, folderName));
		}),
		vscode.commands.registerCommand('extshelf.addExtensionToFolder', async (node?: ShelfNode) => {
			if (!node || node.kind !== 'folder' || node.isVirtual) {
				return;
			}

			const extension = await pickExtension(new Set(node.extensionIds));
			if (!extension) {
				return;
			}

			const nextState = sortFolderExtensionsByName(
				addExtensionToFolder(state, node.folderId, extension.id),
				node.folderId,
			);
			await persistState(nextState);
		}),
		vscode.commands.registerCommand('extshelf.removeFolder', async (node?: ShelfNode) => {
			if (!node || node.kind !== 'folder' || node.isVirtual) {
				return;
			}

			await persistState(removeFolder(state, node.folderId));
		}),
		vscode.commands.registerCommand('extshelf.renameFolder', async (node?: ShelfNode) => {
			if (!node || node.kind !== 'folder' || node.isVirtual) {
				return;
			}

			const currentFolder = state.folders.find(folder => folder.id === node.folderId);
			if (!currentFolder) {
				return;
			}

			const nextName = await vscode.window.showInputBox({
				prompt: vscode.l10n.t('Enter a new folder name'),
				value: currentFolder.name,
				validateInput: createFolderNameValidator(state, node.folderId),
			});

			if (!nextName) {
				return;
			}

			await persistState({
				folders: state.folders.map(folder => (
					folder.id === node.folderId
						? { ...folder, name: nextName.trim() }
						: folder
				)),
			});
		}),
		vscode.commands.registerCommand('extshelf.removeExtensionFromFolder', async (node?: ShelfNode) => {
			if (!node || node.kind !== 'extension') {
				return;
			}

			await persistState(removeExtensionFromFolder(state, node.folderId, node.extensionId));
		}),
		vscode.commands.registerCommand('extshelf.moveExtensionToFolder', async (node?: ShelfNode) => {
			if (!node || node.kind !== 'extension') {
				return;
			}

			const candidateFolders = state.folders
				.filter(folder => folder.id !== node.folderId)
				.map(folder => ({
					label: folder.name,
					description: folder.id,
					folderId: folder.id,
				}));

			if (node.folderId !== UNCATEGORIZED_FOLDER_ID && node.canRemove) {
				candidateFolders.push({
					label: getUncategorizedFolderName(),
					description: vscode.l10n.t('Uncategorized extensions'),
					folderId: UNCATEGORIZED_FOLDER_ID,
				});
			}

			if (candidateFolders.length === 0) {
				vscode.window.showInformationMessage(vscode.l10n.t('No other folder is available. Create a folder first.'));
				return;
			}

			const destination = await vscode.window.showQuickPick(
				candidateFolders.sort((left, right) => left.label.localeCompare(right.label)),
				{ placeHolder: vscode.l10n.t('Select a destination folder') },
			);

			if (!destination) {
				return;
			}

			await moveExtensionNode(
				{
					extensionId: node.extensionId,
					sourceFolderId: node.folderId,
					canRemove: node.canRemove,
				},
				destination.folderId,
			);
		}),
		vscode.commands.registerCommand('extshelf.openExtensionDetails', async (arg?: string | ShelfNode) => {
			const extensionId = typeof arg === 'string'
				? arg
				: arg && arg.kind === 'extension'
					? arg.extensionId
					: undefined;

			if (!extensionId) {
				vscode.window.showInformationMessage(vscode.l10n.t('Select an extension item to open details.'));
				return;
			}

			try {
				await vscode.commands.executeCommand('extension.open', extensionId);
			} catch {
				await vscode.commands.executeCommand('workbench.extensions.action.showExtensionsWithIds', [extensionId]);
			}
		}),
	);

	void refreshInstalledExtensions(false);
}

// This method is called when your extension is deactivated
export function deactivate() { }
