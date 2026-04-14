export interface ShelfFolder {
	id: string;
	name: string;
	extensionIds: string[];
}

export interface ShelfState {
	folders: ShelfFolder[];
}

export const SHELF_STATE_KEY = 'extshelf.shelfState';

export function createEmptyShelfState(): ShelfState {
	return { folders: [] };
}

export function normalizeShelfState(state: Partial<ShelfState> | undefined): ShelfState {
	if (!state || !Array.isArray(state.folders)) {
		return createEmptyShelfState();
	}

	return {
		folders: state.folders
			.filter(folder => typeof folder?.id === 'string' && typeof folder?.name === 'string')
			.map(folder => ({
				id: folder.id,
				name: folder.name.trim(),
				extensionIds: dedupeExtensionIds(folder.extensionIds),
			}))
			.filter(folder => folder.name.length > 0)
	};
}

function normalizeExtensionId(extensionId: string): string {
	return extensionId.trim().toLowerCase();
}

export function dedupeExtensionIds(extensionIds: readonly string[] | undefined): string[] {
	if (!Array.isArray(extensionIds)) {
		return [];
	}

	const normalized = new Set<string>();
	for (const extensionId of extensionIds) {
		if (typeof extensionId === 'string') {
			normalized.add(normalizeExtensionId(extensionId));
		}
	}

	return Array.from(normalized);
}

export function createShelfFolderId(): string {
	return `folder-${crypto.randomUUID()}`;
}

export function addFolder(state: ShelfState, folderName: string): ShelfState {
	const trimmedName = folderName.trim();
	if (!trimmedName) {
		return state;
	}

	return {
		folders: [
			...state.folders,
			{
				id: createShelfFolderId(),
				name: trimmedName,
				extensionIds: [],
			},
		],
	};
}

export function removeFolder(state: ShelfState, folderId: string): ShelfState {
	return {
		folders: state.folders.filter(folder => folder.id !== folderId),
	};
}

export function addExtensionToFolder(state: ShelfState, folderId: string, extensionId: string): ShelfState {
	const normalizedExtensionId = normalizeExtensionId(extensionId);
	if (!normalizedExtensionId) {
		return state;
	}

	return {
		folders: state.folders.map(folder => {
			if (folder.id !== folderId) {
				return folder;
			}

			return {
				...folder,
				extensionIds: dedupeExtensionIds([...folder.extensionIds, normalizedExtensionId]),
			};
		}),
	};
}

export function removeExtensionFromFolder(state: ShelfState, folderId: string, extensionId: string): ShelfState {
	const normalizedExtensionId = normalizeExtensionId(extensionId);
	return {
		folders: state.folders.map(folder => {
			if (folder.id !== folderId) {
				return folder;
			}

			return {
				...folder,
				extensionIds: folder.extensionIds.filter(id => id !== normalizedExtensionId),
			};
		}),
	};
}

export function pruneUnavailableExtensions(state: ShelfState, availableExtensionIds: Iterable<string>): ShelfState {
	const available = new Set<string>();
	for (const extensionId of availableExtensionIds) {
		const normalized = normalizeExtensionId(extensionId);
		if (normalized) {
			available.add(normalized);
		}
	}

	let changed = false;
	const folders = state.folders.map(folder => {
		const filtered = folder.extensionIds.filter(extensionId => available.has(normalizeExtensionId(extensionId)));
		const folderChanged = filtered.length !== folder.extensionIds.length
			|| filtered.some((extensionId, index) => extensionId !== folder.extensionIds[index]);

		if (!folderChanged) {
			return folder;
		}

		changed = true;
		return {
			...folder,
			extensionIds: filtered,
		};
	});

	if (!changed) {
		return state;
	}

	return { folders };
}
