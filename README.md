<p align="center">Language: English | <a href="README.ja.md">日本語</a></p>

# ExtShelf

## Overview

ExtShelf is a VS Code extension for organizing installed extensions with user-defined folders in a dedicated activity bar view.

It supports fast extension management workflows such as adding/removing entries, renaming folders, moving items by drag and drop, and checking update availability from the same view.

## Features

- Create custom folders for installed extensions.
- Add installed extensions to any folder.
- Rename folders.
- Move extensions between folders with drag and drop or context menu.
- Move extensions into the **Uncategorized** virtual folder to remove folder assignment.
- Remove folders and extension entries from the tree.
- Open extension details directly from a tree item.
- Automatically show uncategorized installed extensions in an **Uncategorized** virtual folder.
- Reflect extension install/uninstall changes in the view (new installs appear in **Uncategorized**; uninstalled saved entries are removed during sync).
- Show `●` before extensions with updates available.
- Check extension updates from the view title action (release versions are prioritized for stable installs).

## Usage

1. Open the `EXTSHELF` view from the activity bar.
2. Use the `+` action in the view title to create a folder.
3. Open a folder item menu and choose **Add Extension to Folder**.
4. Select an installed extension from the quick pick list.
5. Reorganize entries with drag and drop or **Move Extension to Folder**.
6. To make an extension uncategorized again, move it to **Uncategorized**.
7. Use **Delete Folder** or **Remove Extension from Folder** from item context menus when needed.

## Requirements

VS Code 1.110 or newer.

## Data and Sync

- Shelf data is stored in extension `globalState`.
- When Settings Sync is enabled, folder structure syncs across machines.
- Synced entries reference extension IDs. Availability still depends on what is installed on each machine.
- The **Uncategorized** folder is generated from currently installed, uncategorized extensions and is not stored as a user-created folder.
- Moving an extension to **Uncategorized** removes its explicit folder assignment from saved shelf data.
- Newly installed extensions appear in **Uncategorized** when extension inventory is synchronized.
- If a saved extension entry is uninstalled, it is removed from saved shelf data during synchronization.

## Development Tips

For faster local iteration:

- Use the `watch` task once, then launch `Run Extension (Fast)` to skip waiting for pre-launch build tasks.
- Use `npm run test:quick` when watch tasks are already running and build outputs are up to date.

## Extension Settings

This extension does not add settings yet. Folder state is stored automatically in the user global state.

## Known Issues

- Entries shown in the virtual **Uncategorized** folder are read-only (you cannot remove them directly from that folder).
- Marketplace/details opening behavior depends on VS Code built-in commands.

## Release Notes

Initial version includes folder creation, extension assignment, removal, and extension detail opening.

## License

This project is licensed under Mozilla Public License 2.0 (MPL-2.0).

## Third-Party Licenses

| Component | License | Source |
| --- | --- | --- |
| Material Design Icons | Apache License 2.0 | https://github.com/google/material-design-icons |

## Support

Please open an issue in the repository where this extension is hosted.

