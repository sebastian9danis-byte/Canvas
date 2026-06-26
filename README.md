# Canvas

A minimalist, Apple-inspired desktop app for planning your day — or anything else — on an infinite freeform board.

Instead of rigid rows and columns, you drop **text, sticky notes, checklists, images, shapes, and freehand drawings** anywhere you like, connect them with arrows, and arrange everything visually. Add due dates and see them in a **calendar** or **timeline** view.

<p align="center">
  <img src="build/icon.png" width="120" alt="Canvas icon" />
</p>

<!-- Add a screenshot here once you have one:
<p align="center"><img src="docs/screenshot.png" width="800" alt="Canvas screenshot" /></p>
-->

## Features

- **Infinite freeform canvas** — zoom, pan, and place anything anywhere
- **Item types** — headings, sticky notes, checklists, images, shapes (rectangle/ellipse/line), link cards, and freehand pen drawings
- **Connectors** — link items together with arrows that follow them as you move
- **Due dates & reminders** — with overdue/soon badges, plus **calendar** and **timeline** views
- **Multiple boards** — a side panel to search, reorder, pin, duplicate, and manage them
- **Templates** — Daily, Weekly, Kanban, Project, and Brainstorm starting layouts
- **Productivity** — multi-select, copy/paste, undo/redo, duplicate, snap-to-grid, auto-arrange
- **Command palette** (`Ctrl+K`), keyboard shortcuts (`?`), right-click menus, focus mode
- **Light & dark mode**, accent color picker, minimap
- **Export** to PNG, PDF, or a portable `.json` board file
- **Version history** — restore earlier states of a board

## Built for desktop

- **Fully offline** — no account, no cloud required
- **Saves to a real file on disk** (no browser storage size limit, so load all the images you want)
- **Automatic backups** — keeps the last 10 snapshots; manual backup/restore from the menu
- **System-tray icon**, optional **launch-on-startup**, and **window size/position memory**
- **Self-updating** via [electron-updater](https://www.electron.build/auto-update)

## Download & install (Windows)

1. Download the latest **`Canvas Setup x.y.z.exe`** from the [Releases](#) page.
2. Run it. Since the app isn't code-signed yet, Windows SmartScreen may warn — click **More info → Run anyway**.
3. The installer creates Desktop and Start-menu shortcuts.

Your boards are stored at:
`%APPDATA%\canvas-planner\canvas-data.json` (backups in the `backups` subfolder).

## Build from source

Requires [Node.js](https://nodejs.org) (LTS).

```bash
npm install          # install dependencies
npm run icon         # (re)generate the app icon
npm start            # run the app in development
npm run dist         # build the Windows installer into release/
```

### Testing auto-update locally

The update feed defaults to a local server (`http://localhost:8137/`) for personal testing:

```bash
npm run dist             # build a new version (bump "version" in package.json first)
npm run serve-updates    # serve the release/ folder as the update feed
```

Then launch the installed app and use **Check for updates** (command palette, tray, or File menu). To ship public updates, change the `publish` block in `package.json` from the `generic` provider to `github` and publish releases there.

## Tech

- [Electron](https://www.electronjs.org/) shell (`main.js`, `preload.js`)
- A single self-contained `index.html` renderer — vanilla HTML/CSS/JS, no framework
- [electron-builder](https://www.electron.build/) for packaging, [electron-updater](https://www.electron.build/auto-update) for updates

## License

MIT
