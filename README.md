# ComfyUI-Workflow-Browser

A workflow library/browser for ComfyUI. Browse, search, tag, categorize, and load shared workflows from a designated folder, with metadata stored in SQLite.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Python](https://img.shields.io/badge/python-3.9%2B-blue.svg)

![Workflow Browser](docs/images/hero.png)


## Features

- **Browse & Search** — Grid and list views with thumbnails, tag filtering, category filtering, full-text search, and sort options
- **Save Workflows** — Capture the current ComfyUI graph with title, description, author, tags, category, and an optional thumbnail
- **Edit Metadata** — Update workflow details, tags, category, and thumbnail in place
- **SQLite Metadata** — All metadata is stored in a local SQLite database co-located with your workflow folder
- **Auto-refresh** — Detects external changes to the workflow folder and refreshes the view
- **Settings UI** — Configure the workflow folder and default author from the in-app Settings tab
- **Environment Overrides** — Lock the folder/author via `COMFY_BROWSER_PATH` / `COMFY_BROWSER_AUTHOR` for managed deployments

| Grid View | List View |
|---|---|
| ![Grid](docs/images/grid.png) | ![List](docs/images/list.png) |

![Detail](docs/images/detail.png)

## Installation

### Via ComfyUI-Manager
Search for **ComfyUI-Workflow-Browser** in ComfyUI-Manager and install.

### Manual
```bash
cd ComfyUI/custom_nodes
git clone https://github.com/junopark00/ComfyUI-Workflow-Browser.git
cd ComfyUI-Workflow-Browser/ui
npm install
npm run build
```
Restart ComfyUI. The Workflow Browser tab appears in the sidebar.

## Usage

### 1. First-time setup
Open ComfyUI in your browser and click the **Workflow Browser** tab in the sidebar. On the first run, a setup prompt asks for the **workflow folder** — pick a directory where your `.json` workflow files live (or will be saved). The folder is scanned recursively and a `workflow_browser.db` SQLite file is created next to it for metadata.

![Setup](docs/images/setup.png)

### 2. Browse workflows
The **Browse** tab lists every workflow found in the folder.

- **View toggle** — Switch between Grid (thumbnails) and List (compact table) in the toolbar.
- **Search** — Type in the search box to match against name, description, tags, and author.
- **Filter** — Use the filter panel to narrow by category, tags, or author. Multiple tags act as AND.
- **Sort** — Sort by updated, created, or name (asc/desc).
- **Refresh** — The browser auto-detects file changes; click the refresh icon to force a rescan.

### 3. Save the current workflow
1. Build or open a graph in ComfyUI as usual.
2. Open the **Save** tab in the Workflow Browser.
3. Fill in:
   - **Name** (required) — used as the filename (`name.json`).
   - **Category** (required) — folder-like grouping. Typing a new name prompts to create it.
   - **Author**, **Tags** (comma-separated), **Description**, **Thumbnail** (drag & drop or click to upload).
4. Click **Save Workflow**. If a file with the same name exists in that category, you'll be asked to overwrite.

### 4. Load a workflow
Click a workflow card (Grid) or row (List) to open the **Detail** view, then **Load Workflow**. The graph replaces your current ComfyUI canvas. If the workflow uses node types not currently installed, a warning lists the missing nodes before loading.

### 5. Edit metadata
In the Detail view you can change name, description, author, tags, category, and thumbnail. **Save Changes** becomes active as soon as anything is modified (including thumbnail upload/replace/remove). Renaming the category to a new one prompts for confirmation.

### 6. Delete
The **Delete** button in the Detail view removes the workflow from the browser. Tick *“Also delete the original .json file from disk”* to remove the underlying file as well; otherwise only the metadata entry is dropped and the file remains on disk.

## Configuration

Open the **Settings** tab inside the Workflow Browser to set:
- **Workflow folder** — Directory scanned for `.json` workflow files
- **Default author** — Pre-filled in the Save / Edit dialogs

![Settings](docs/images/settings.png)

### Environment variables (optional)

| Variable | Effect |
|---|---|
| `COMFY_BROWSER_PATH` | Locks the workflow folder. Accepts `os.pathsep`-separated list; the first valid path is used. |
| `COMFY_BROWSER_AUTHOR` | Locks the default author name. |

When set, the corresponding fields in the Settings UI are disabled and the server enforces the value on every write.

## Project Structure

```
ComfyUI-Workflow-Browser/
├── __init__.py            # ComfyUI entry point, registers routes & static assets
├── server.py              # aiohttp REST API
├── db.py                  # SQLite WorkflowDB
├── pyproject.toml         # Registry metadata
├── ui/                    # React 18 + Vite + TypeScript frontend
└── dist/workflow_browser/ # Built assets (generated)
```

## Development

```bash
cd ui
npm install
npm run dev      # Vite dev server (proxies ComfyUI scripts from 127.0.0.1:8188)
npm run build    # Production build into ../dist/workflow_browser/
npm run lint
npm test
```

## License

[MIT](LICENSE) © junopark00
