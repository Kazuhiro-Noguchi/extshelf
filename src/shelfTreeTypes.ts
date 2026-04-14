export type ShelfNode = ShelfFolderNode | ShelfExtensionNode;

export interface ShelfFolderNode {
	readonly kind: 'folder';
	readonly folderId: string;
	readonly name: string;
	readonly extensionIds: readonly string[];
	readonly isVirtual: boolean;
}

export interface ShelfExtensionNode {
	readonly kind: 'extension';
	readonly folderId: string;
	readonly extensionId: string;
	readonly canRemove: boolean;
}

export interface DraggedExtensionNode {
	readonly extensionId: string;
	readonly sourceFolderId: string;
	readonly canRemove: boolean;
}

export interface ExtensionUpdateInfo {
	readonly latestVersion: string;
}
