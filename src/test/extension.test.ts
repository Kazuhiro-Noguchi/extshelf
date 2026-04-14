import * as assert from 'assert';

import {
	addExtensionToFolder,
	addFolder,
	normalizeShelfState,
	pruneUnavailableExtensions,
	removeExtensionFromFolder,
	removeFolder,
} from '../shelfState';

function createInitialState() {
	return normalizeShelfState(undefined);
}

function createStateWithSingleFolder() {
	const withFolder = addFolder(createInitialState(), 'Productivity');
	const folder = withFolder.folders[0];
	assert.ok(folder);
	return { withFolder, folderId: folder.id };
}

suite('Shelf state helpers', () => {
	test('normalizes folders and deduplicates extension IDs', () => {
		const state = normalizeShelfState({
			folders: [
				{ id: '1', name: '  Tools  ', extensionIds: ['A.B', 'a.b', 'C.D'] },
				{ id: '2', name: '   ', extensionIds: ['x.y'] },
			],
		});

		assert.strictEqual(state.folders.length, 1);
		assert.deepStrictEqual(state.folders[0], {
			id: '1',
			name: 'Tools',
			extensionIds: ['a.b', 'c.d'],
		});
	});

	test('adds and removes folders and extensions', () => {
		const { withFolder, folderId } = createStateWithSingleFolder();

		const withExtension = addExtensionToFolder(withFolder, folderId, 'ms-python.python');
		assert.deepStrictEqual(withExtension.folders[0].extensionIds, ['ms-python.python']);

		const withoutExtension = removeExtensionFromFolder(withExtension, folderId, 'ms-python.python');
		assert.deepStrictEqual(withoutExtension.folders[0].extensionIds, []);

		const withoutFolder = removeFolder(withoutExtension, folderId);
		assert.strictEqual(withoutFolder.folders.length, 0);
	});

	test('removes uninstalled extensions during refresh pruning', () => {
		const state = normalizeShelfState({
			folders: [
				{
					id: 'folder-1',
					name: 'Tools',
					extensionIds: ['ms-python.python', 'ms-vscode.cpptools'],
				},
			],
		});

		const pruned = pruneUnavailableExtensions(state, ['ms-python.python']);

		assert.deepStrictEqual(pruned.folders[0].extensionIds, ['ms-python.python']);
	});
});
