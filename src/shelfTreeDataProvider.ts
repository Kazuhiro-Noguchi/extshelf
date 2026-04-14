import * as vscode from 'vscode';
import { TREE_MIME_TYPE, UNCATEGORIZED_FOLDER_ID, getUncategorizedFolderName } from './shelfConstants';
import {
	getExtensionLabel,
	getExtensionPublisher,
	getTreeItemIcon,
	listUserInstalledExtensions,
} from './extensionCatalog';
import type { ShelfState } from './shelfState';
import type {
	DraggedExtensionNode,
	ExtensionUpdateInfo,
	ShelfExtensionNode,
	ShelfFolderNode,
	ShelfNode,
} from './shelfTreeTypes';

export class ShelfTreeDataProvider implements vscode.TreeDataProvider<ShelfNode>, vscode.TreeDragAndDropController<ShelfNode> {
	private readonly changeEmitter = new vscode.EventEmitter<void>();
	readonly onDidChangeTreeData = this.changeEmitter.event;
	readonly dragMimeTypes = [TREE_MIME_TYPE];
	readonly dropMimeTypes = [TREE_MIME_TYPE];

	constructor(
		private readonly getState: () => ShelfState,
		private readonly getExtensionById: (extensionId: string) => vscode.Extension<unknown> | undefined,
		private readonly getUpdateInfo: (extensionId: string, installedVersion: string | undefined) => ExtensionUpdateInfo | undefined,
		private readonly moveExtensionNode: (dragged: DraggedExtensionNode, targetFolderId: string) => Promise<void>,
	) { }

	refresh(): void {
		this.changeEmitter.fire();
	}

	getTreeItem(element: ShelfNode): vscode.TreeItem {
		if (element.kind === 'folder') {
			const item = new vscode.TreeItem(element.name, vscode.TreeItemCollapsibleState.Expanded);
			item.description = vscode.l10n.t(
				'{0} item{1}',
				element.extensionIds.length,
				element.extensionIds.length === 1 ? '' : 's',
			);
			item.contextValue = element.isVirtual ? 'extshelf-folder-other' : 'extshelf-folder';
			item.iconPath = new vscode.ThemeIcon('folder');
			return item;
		}

		const extension = this.getExtensionById(element.extensionId);
		const label = extension?.packageJSON?.displayName ?? extension?.packageJSON?.name ?? element.extensionId;
		const updateInfo = this.getUpdateInfo(element.extensionId, extension?.packageJSON?.version);
		const decoratedLabel = updateInfo ? `● ${label}` : label;
		const publisher = getExtensionPublisher(extension, element.extensionId);
		const item = new vscode.TreeItem(decoratedLabel, vscode.TreeItemCollapsibleState.None);
		item.description = updateInfo
			? `${publisher} · ${vscode.l10n.t('Update available: v{0}', updateInfo.latestVersion)}`
			: publisher;
		item.tooltip = updateInfo
			? vscode.l10n.t(
				'{0}\n\nInstalled: v{1}\nLatest: v{2}',
				extension?.packageJSON?.description ?? extension?.id ?? element.extensionId,
				extension?.packageJSON?.version ?? 'unknown',
				updateInfo.latestVersion,
			)
			: extension?.packageJSON?.description ?? extension?.id ?? element.extensionId;
		item.contextValue = element.canRemove ? 'extshelf-extension' : 'extshelf-extension-readonly';
		item.iconPath = getTreeItemIcon(extension);
		item.command = {
			command: 'extshelf.openExtensionDetails',
			title: vscode.l10n.t('Open Extension Details'),
			arguments: [element.extensionId],
		};
		return item;
	}

	getChildren(element?: ShelfNode): ShelfNode[] {
		const state = this.getState();
		if (!element) {
			const folderNodes: ShelfFolderNode[] = state.folders.map(folder => ({
				kind: 'folder',
				folderId: folder.id,
				name: folder.name,
				extensionIds: folder.extensionIds,
				isVirtual: false,
			}));

			const uncategorizedExtensionIds = this.getUncategorizedExtensionIds(state);
			if (uncategorizedExtensionIds.length > 0) {
				folderNodes.push({
					kind: 'folder',
					folderId: UNCATEGORIZED_FOLDER_ID,
					name: getUncategorizedFolderName(),
					extensionIds: uncategorizedExtensionIds,
					isVirtual: true,
				});
			}

			return folderNodes;
		}

		if (element.kind === 'folder') {
			return element.extensionIds.map(extensionId => ({
				kind: 'extension',
				folderId: element.folderId,
				extensionId,
				canRemove: !element.isVirtual,
			}));
		}

		return [];
	}

	getParent(_element: ShelfNode): ShelfNode | undefined {
		return undefined;
	}

	handleDrag(source: readonly ShelfNode[], dataTransfer: vscode.DataTransfer): void {
		const draggedExtensions = source
			.filter((node): node is ShelfExtensionNode => node.kind === 'extension')
			.map(node => ({
				extensionId: node.extensionId,
				sourceFolderId: node.folderId,
				canRemove: node.canRemove,
			}));

		if (draggedExtensions.length === 0) {
			return;
		}

		dataTransfer.set(TREE_MIME_TYPE, new vscode.DataTransferItem(JSON.stringify(draggedExtensions)));
	}

	async handleDrop(target: ShelfNode | undefined, dataTransfer: vscode.DataTransfer): Promise<void> {
		if (!target) {
			return;
		}

		const targetFolderId = target.folderId;
		const dragItem = dataTransfer.get(TREE_MIME_TYPE);
		if (!dragItem) {
			return;
		}

		let parsedItems: DraggedExtensionNode[] = [];
		try {
			const rawValue = dragItem.value;
			const serialized = typeof rawValue === 'string' ? rawValue : String(rawValue);
			const value = JSON.parse(serialized) as unknown;
			if (!Array.isArray(value)) {
				return;
			}

			parsedItems = value
				.filter((item): item is DraggedExtensionNode => (
					typeof item === 'object' &&
					item !== null &&
					typeof (item as DraggedExtensionNode).extensionId === 'string' &&
					typeof (item as DraggedExtensionNode).sourceFolderId === 'string' &&
					typeof (item as DraggedExtensionNode).canRemove === 'boolean'
				));
		} catch {
			return;
		}

		for (const dragged of parsedItems) {
			await this.moveExtensionNode(dragged, targetFolderId);
		}
	}

	private getUncategorizedExtensionIds(state: ShelfState): string[] {
		const categorizedExtensionIds = new Set(
			state.folders.flatMap(folder => folder.extensionIds.map(extensionId => extensionId.toLowerCase())),
		);

		return listUserInstalledExtensions()
			.filter(extension => !categorizedExtensionIds.has(extension.id.toLowerCase()))
			.sort((left, right) => getExtensionLabel(left).localeCompare(getExtensionLabel(right)))
			.map(extension => extension.id.toLowerCase());
	}
}
