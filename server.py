import json
import os
import time
import uuid
from aiohttp import web
from .db import WorkflowDB

# ── State ───────────────────────────────────────────────────
_config_path = None
_db = None


def _settings_path():
    global _config_path
    if _config_path is None:
        # Store settings in ComfyUI user directory (user/default/)
        # so they persist even when the plugin directory is mirrored/synced.
        try:
            import folder_paths
            user_dir = folder_paths.get_user_directory()
            wb_dir = os.path.join(user_dir, "workflow-browser")
            os.makedirs(wb_dir, exist_ok=True)
            _config_path = os.path.join(wb_dir, "settings.json")
        except Exception:
            # Fallback to plugin directory if folder_paths is unavailable
            _config_path = os.path.join(os.path.dirname(__file__), ".settings.json")
    return _config_path


def _load_settings():
    p = _settings_path()
    if os.path.isfile(p):
        try:
            with open(p, "r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, OSError):
            pass
    return {}


def _save_settings(data):
    with open(_settings_path(), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def _env_workflow_folder():
    """Return the first valid path from COMFY_BROWSER_PATH env var (os.pathsep-separated), or None."""
    raw = os.environ.get("COMFY_BROWSER_PATH", "").strip()
    if not raw:
        return None
    candidates = [p.strip().strip('"') for p in raw.split(os.pathsep) if p.strip()]
    if not candidates:
        return None
    return candidates[0]


def _env_author():
    """Return the author name from COMFY_BROWSER_AUTHOR env var, or None."""
    raw = os.environ.get("COMFY_BROWSER_AUTHOR", "").strip().strip('"')
    return raw or None


def get_workflow_folder():
    env_folder = _env_workflow_folder()
    if env_folder:
        if not os.path.isdir(env_folder):
            try:
                os.makedirs(env_folder, exist_ok=True)
            except OSError:
                pass
        if os.path.isdir(env_folder):
            return env_folder

    settings = _load_settings()
    folder = settings.get("workflow_folder", "")
    if folder and os.path.isdir(folder):
        return folder
    # Default: ComfyUI root / workflows
    import folder_paths
    default = os.path.join(folder_paths.base_path, "workflows")
    os.makedirs(default, exist_ok=True)
    return default


def get_db():
    global _db
    folder = get_workflow_folder()
    if _db is None or _db.workflow_folder != folder or not os.path.isfile(_db.db_path):
        _db = WorkflowDB(folder)
        _db.initialize()
    return _db


# ── API Handlers ────────────────────────────────────────────

async def list_workflows(request):
    query = request.rel_url.query.get("query", None)
    updated_by = request.rel_url.query.get("updated_by", None)
    tags = request.rel_url.query.get("tags", None)
    category = request.rel_url.query.get("category", None)
    sort_by = request.rel_url.query.get("sort_by", "updated_at")
    sort_order = request.rel_url.query.get("sort_order", "desc")
    try:
        page = int(request.rel_url.query.get("page", 1))
    except ValueError:
        page = 1
    try:
        limit = min(int(request.rel_url.query.get("limit", 50)), 200)
    except ValueError:
        limit = 50

    try:
        db = get_db()
        result = db.list_workflows(
            query=query, updated_by=updated_by, tags=tags,
            category=category, page=page, limit=limit,
            sort_by=sort_by, sort_order=sort_order,
        )
        return web.json_response(result)
    except Exception as e:
        return web.json_response({"error": f"Database error: {e}"}, status=500)


async def get_workflow(request):
    try:
        wid = int(request.match_info["id"])
    except (ValueError, KeyError):
        return web.json_response({"error": "Invalid workflow ID"}, status=400)

    try:
        db = get_db()
        wf = db.get_workflow(wid)
        if wf is None:
            return web.json_response({"error": "Workflow not found"}, status=404)
        return web.json_response(wf)
    except Exception as e:
        return web.json_response({"error": f"Database error: {e}"}, status=500)


async def create_workflow(request):
    try:
        data = await request.json()
    except json.JSONDecodeError:
        return web.json_response({"error": "Invalid JSON body"}, status=400)

    required = ["filename", "workflow_json", "category"]
    for field in required:
        if field not in data:
            return web.json_response({"error": f"Missing field: {field}"}, status=400)

    db = get_db()
    forced_author = _env_author()
    created_by = forced_author if forced_author else data.get("created_by", data.get("author", ""))
    updated_by = forced_author if forced_author else data.get("updated_by", data.get("author", ""))
    wf = db.create_workflow(
        filename=data["filename"],
        name=data.get("name", data["filename"]),
        category=data["category"],
        description=data.get("description", ""),
        created_by=created_by,
        updated_by=updated_by,
        tags=data.get("tags", []),
        workflow_json=data["workflow_json"],
    )
    if wf is None:
        return web.json_response({"error": "Workflow with this filepath already exists"}, status=409)
    return web.json_response(wf, status=201)


async def update_workflow(request):
    try:
        wid = int(request.match_info["id"])
    except (ValueError, KeyError):
        return web.json_response({"error": "Invalid workflow ID"}, status=400)
    try:
        data = await request.json()
    except json.JSONDecodeError:
        return web.json_response({"error": "Invalid JSON body"}, status=400)

    db = get_db()
    forced_author = _env_author()
    if forced_author:
        # Author fields are locked by COMFY_BROWSER_AUTHOR; ignore client-supplied values.
        data.pop("created_by", None)
        data["updated_by"] = forced_author
    try:
        wf = db.update_workflow(wid, **data)
    except ValueError as e:
        return web.json_response({"error": str(e)}, status=409)
    if wf is None:
        return web.json_response({"error": "Workflow not found"}, status=404)
    return web.json_response(wf)


async def delete_workflow(request):
    try:
        wid = int(request.match_info["id"])
    except (ValueError, KeyError):
        return web.json_response({"error": "Invalid workflow ID"}, status=400)

    db = get_db()
    existing = db.get_workflow(wid)
    if existing is None:
        return web.json_response({"error": "Workflow not found"}, status=404)

    delete_file = False
    try:
        data = await request.json()
        delete_file = bool(data.get("delete_file", False))
    except (json.JSONDecodeError, Exception):
        pass

    if delete_file:
        db.delete_workflow(wid, delete_file=True)
    else:
        db.deactivate_workflow(wid)

    return web.json_response({"success": True})


async def get_settings(request):
    settings = _load_settings()
    env_folder = _env_workflow_folder()
    explicit = env_folder if (env_folder and os.path.isdir(env_folder)) else settings.get("workflow_folder", "")
    configured = bool(explicit and os.path.isdir(explicit))
    has_browser = os.path.isdir(os.path.join(explicit, ".browser")) if configured else False
    has_workflows = False
    if configured and not has_browser:
        for root_dir, dirs, files in os.walk(explicit):
            rel = os.path.relpath(root_dir, explicit)
            if rel.startswith(".browser"):
                dirs.clear()
                continue
            if any(f.lower().endswith(".json") for f in files):
                has_workflows = True
                break
    return web.json_response({
        "workflow_folder": explicit if configured else "",
        "default_author": _env_author() or settings.get("default_author", ""),
        "folder_locked": bool(env_folder),
        "author_locked": bool(_env_author()),
        "configured": configured,
        "has_browser": has_browser,
        "has_workflows": has_workflows,
    })


async def update_settings(request):
    try:
        data = await request.json()
    except json.JSONDecodeError:
        return web.json_response({"error": "Invalid JSON body"}, status=400)

    settings = _load_settings()
    changed = False
    folder_changed = False

    if "workflow_folder" in data:
        if _env_workflow_folder():
            return web.json_response(
                {"error": "Workflow folder is locked by COMFY_BROWSER_PATH environment variable"},
                status=400,
            )
        new_folder = (data.get("workflow_folder") or "").strip()
        if not new_folder:
            return web.json_response({"error": "workflow_folder is required"}, status=400)
        if not os.path.isdir(new_folder):
            return web.json_response({"error": "Folder does not exist"}, status=400)
        if settings.get("workflow_folder") != new_folder:
            settings["workflow_folder"] = new_folder
            changed = True
            folder_changed = True

    if "default_author" in data:
        if _env_author():
            return web.json_response(
                {"error": "Default author is locked by COMFY_BROWSER_AUTHOR environment variable"},
                status=400,
            )
        new_author = (data.get("default_author") or "").strip()
        if settings.get("default_author", "") != new_author:
            settings["default_author"] = new_author
            changed = True

    if changed:
        _save_settings(settings)

    if folder_changed:
        global _db
        _db = None  # Force re-init on next access
        get_db()

    return web.json_response({
        "workflow_folder": settings.get("workflow_folder", ""),
        "default_author": _env_author() or settings.get("default_author", ""),
    })


async def scan_folder(request):
    try:
        db = get_db()
        result = db.scan_folder()
        return web.json_response(result)
    except Exception as e:
        return web.json_response({"error": f"Scan error: {e}"}, status=500)


async def browse_folder(request):
    """Open a native OS folder dialog and return the selected path."""
    import asyncio
    import sys
    import subprocess

    loop = asyncio.get_running_loop()

    def _pick_folder():
        # Windows: use PowerShell's FolderBrowserDialog (reliable, no tkinter dependency)
        if sys.platform == "win32":
            try:
                ps_script = (
                    "Add-Type -AssemblyName System.Windows.Forms;"
                    "$f = New-Object System.Windows.Forms.Form;"
                    "$f.TopMost = $true;"
                    "$f.ShowInTaskbar = $false;"
                    "$f.WindowState = 'Minimized';"
                    "$f.Show();"
                    "$f.Hide();"
                    "$d = New-Object System.Windows.Forms.FolderBrowserDialog;"
                    "$d.Description = 'Select Workflow Folder';"
                    "$d.RootFolder = 'MyComputer';"
                    "if ($d.ShowDialog($f) -eq 'OK') { $d.SelectedPath };"
                    "$f.Dispose()"
                )
                result = subprocess.run(
                    ["powershell", "-NoProfile", "-WindowStyle", "Hidden",
                     "-Command", ps_script],
                    capture_output=True, text=True, timeout=120,
                )
                path = result.stdout.strip()
                if path:
                    return path
            except Exception:
                pass

        # Fallback: tkinter (macOS / Linux / Windows if PowerShell fails)
        try:
            import tkinter as tk
            from tkinter import filedialog
            root = tk.Tk()
            root.withdraw()
            try:
                root.attributes("-topmost", True)
            except Exception:
                pass
            folder = filedialog.askdirectory(
                title="Select Workflow Folder",
                mustexist=True,
            )
            root.destroy()
            return folder or ""
        except Exception:
            return ""

    path = await loop.run_in_executor(None, _pick_folder)
    return web.json_response({"path": path})


async def check_folder(request):
    """Check if a folder exists, has .browser, and has existing workflow JSONs."""
    folder = request.rel_url.query.get("path", "").strip()
    if not folder:
        return web.json_response({"error": "path is required"}, status=400)
    exists = os.path.isdir(folder)
    has_browser = os.path.isdir(os.path.join(folder, ".browser")) if exists else False
    has_workflows = False
    if exists and not has_browser:
        for root_dir, dirs, files in os.walk(folder):
            rel = os.path.relpath(root_dir, folder)
            if rel.startswith(".browser"):
                dirs.clear()
                continue
            if any(f.lower().endswith(".json") for f in files):
                has_workflows = True
                break
    return web.json_response({
        "exists": exists,
        "has_browser": has_browser,
        "has_workflows": has_workflows,
    })


async def list_categories(request):
    try:
        db = get_db()
        cats = db.list_categories()
        return web.json_response(cats)
    except Exception as e:
        return web.json_response({"error": f"Database error: {e}"}, status=500)


async def list_tags(request):
    try:
        db = get_db()
        tags = db.list_tags()
        return web.json_response(tags)
    except Exception as e:
        return web.json_response({"error": f"Database error: {e}"}, status=500)


async def create_category(request):
    try:
        data = await request.json()
    except json.JSONDecodeError:
        return web.json_response({"error": "Invalid JSON body"}, status=400)

    cat_type = data.get("type", "")
    name = data.get("name", "").strip()
    parent_id = data.get("parent_id")
    created_by = data.get("created_by", "")

    if cat_type not in ("main", "sub"):
        return web.json_response({"error": "type must be 'main' or 'sub'"}, status=400)
    if not name:
        return web.json_response({"error": "name is required"}, status=400)
    if cat_type == "sub" and not parent_id:
        return web.json_response({"error": "parent_id is required for subcategories"}, status=400)

    db = get_db()
    try:
        cat = db.create_category(cat_type, name, parent_id, created_by)
    except ValueError as e:
        return web.json_response({"error": str(e)}, status=400)

    if cat is None:
        return web.json_response({"error": "Category already exists"}, status=409)
    return web.json_response(cat, status=201)


async def delete_category(request):
    try:
        cid = int(request.match_info["id"])
    except (ValueError, KeyError):
        return web.json_response({"error": "Invalid category ID"}, status=400)
    db = get_db()
    db.delete_category(cid)
    return web.json_response({"success": True})


async def check_duplicate(request):
    category = request.rel_url.query.get("category", "")
    filename = request.rel_url.query.get("filename", "")
    if not filename:
        return web.json_response({"error": "filename is required"}, status=400)
    db = get_db()
    dup = db.check_duplicate(category, filename)
    return web.json_response(dup if dup else {"duplicate": False})


async def poll(request):
    try:
        db = get_db()
        info = db.get_change_info()
        return web.json_response(info)
    except Exception as e:
        return web.json_response({"error": f"Database error: {e}"}, status=500)


async def check_nodes(request):
    """Check which node types from the given list are missing."""
    try:
        data = await request.json()
    except json.JSONDecodeError:
        return web.json_response({"error": "Invalid JSON body"}, status=400)

    node_types = data.get("node_types", [])
    if not isinstance(node_types, list):
        return web.json_response({"error": "node_types must be a list"}, status=400)

    available = set()
    try:
        import nodes
        available = set(nodes.NODE_CLASS_MAPPINGS.keys())
    except Exception:
        # If we can't import nodes, return empty (can't check)
        return web.json_response({"missing": [], "available_count": 0})

    missing = [nt for nt in node_types if nt not in available]
    return web.json_response({
        "missing": missing,
        "available_count": len(available),
    })


async def save_current_workflow(request):
    try:
        data = await request.json()
    except json.JSONDecodeError:
        return web.json_response({"error": "Invalid JSON body"}, status=400)

    if "workflow_json" not in data:
        return web.json_response({"error": "Missing workflow_json"}, status=400)

    name = data.get("name", "Untitled Workflow")
    category = data.get("category", "")

    if not category:
        return web.json_response({"error": "category is required"}, status=400)

    safe_name = name.replace(" ", "_")
    filename = safe_name + ".json"

    author_in = data.get("author", "")
    created_by = data.get("created_by", author_in)
    updated_by = data.get("updated_by", author_in)

    db = get_db()
    wf = db.create_workflow(
        filename=filename,
        name=name,
        category=category,
        description=data.get("description", ""),
        created_by=created_by,
        updated_by=updated_by,
        tags=data.get("tags", []),
        workflow_json=data["workflow_json"],
    )
    if wf is None:
        # filepath collision — append timestamp
        ts = str(int(time.time()))
        filename = safe_name + f"_{ts}.json"
        wf = db.create_workflow(
            filename=filename,
            name=name,
            category=category,
            description=data.get("description", ""),
            created_by=created_by,
            updated_by=updated_by,
            tags=data.get("tags", []),
            workflow_json=data["workflow_json"],
        )
    return web.json_response(wf, status=201)


_ALLOWED_THUMB_EXT = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
_MAX_THUMB_SIZE = 5 * 1024 * 1024  # 5 MB


async def upload_thumbnail(request):
    """Upload or replace a thumbnail image for a workflow (multipart/form-data)."""
    try:
        wid = int(request.match_info["id"])
    except (ValueError, KeyError):
        return web.json_response({"error": "Invalid workflow ID"}, status=400)

    db = get_db()
    wf = db.get_workflow(wid)
    if wf is None:
        return web.json_response({"error": "Workflow not found"}, status=404)

    reader = await request.multipart()
    field = await reader.next()
    if field is None or field.name != "thumbnail":
        return web.json_response({"error": "Missing thumbnail field"}, status=400)

    orig_filename = field.filename or "thumb.png"
    ext = os.path.splitext(orig_filename)[1].lower()
    if ext not in _ALLOWED_THUMB_EXT:
        return web.json_response(
            {"error": f"Unsupported image type: {ext}"},
            status=400,
        )

    # Read with size limit
    chunks = []
    total = 0
    while True:
        chunk = await field.read_chunk(8192)
        if not chunk:
            break
        total += len(chunk)
        if total > _MAX_THUMB_SIZE:
            return web.json_response({"error": "Thumbnail too large (max 5 MB)"}, status=400)
        chunks.append(chunk)
    data = b"".join(chunks)
    if not data:
        return web.json_response({"error": "Empty file"}, status=400)

    # Delete old thumbnail if exists
    thumb_dir = db.get_thumbnail_dir()
    if wf.get("thumbnail"):
        old_path = os.path.join(thumb_dir, wf["thumbnail"])
        if os.path.isfile(old_path):
            try:
                os.remove(old_path)
            except OSError:
                pass

    # Save new thumbnail
    thumb_name = f"{wid}_{uuid.uuid4().hex[:8]}{ext}"
    thumb_path = os.path.join(thumb_dir, thumb_name)
    with open(thumb_path, "wb") as f:
        f.write(data)

    db.set_thumbnail(wid, thumb_name)
    return web.json_response({"thumbnail": thumb_name})


async def delete_thumbnail(request):
    """Remove a workflow's thumbnail."""
    try:
        wid = int(request.match_info["id"])
    except (ValueError, KeyError):
        return web.json_response({"error": "Invalid workflow ID"}, status=400)

    db = get_db()
    wf = db.get_workflow(wid)
    if wf is None:
        return web.json_response({"error": "Workflow not found"}, status=404)

    if wf.get("thumbnail"):
        thumb_dir = db.get_thumbnail_dir()
        old_path = os.path.join(thumb_dir, wf["thumbnail"])
        if os.path.isfile(old_path):
            try:
                os.remove(old_path)
            except OSError:
                pass
        db.set_thumbnail(wid, "")

    return web.json_response({"success": True})


async def serve_thumbnail(request):
    """Serve a thumbnail image file."""
    filename = request.match_info["filename"]
    # Prevent path traversal
    if "/" in filename or "\\" in filename or ".." in filename:
        return web.json_response({"error": "Invalid filename"}, status=400)

    db = get_db()
    thumb_dir = db.get_thumbnail_dir()
    filepath = os.path.join(thumb_dir, filename)
    if not os.path.isfile(filepath):
        return web.json_response({"error": "Not found"}, status=404)

    return web.FileResponse(filepath)


# ── Route Registration ──────────────────────────────────────

def register_routes(routes):
    # Static paths first, then dynamic {id} paths
    routes.get("/workflow-browser/api/settings")(get_settings)
    routes.put("/workflow-browser/api/settings")(update_settings)
    routes.get("/workflow-browser/api/poll")(poll)
    routes.post("/workflow-browser/api/check-nodes")(check_nodes)
    routes.get("/workflow-browser/api/categories")(list_categories)
    routes.post("/workflow-browser/api/categories")(create_category)
    routes.delete("/workflow-browser/api/categories/{id}")(delete_category)
    routes.get("/workflow-browser/api/tags")(list_tags)
    routes.get("/workflow-browser/api/check-duplicate")(check_duplicate)
    routes.post("/workflow-browser/api/scan")(scan_folder)
    routes.post("/workflow-browser/api/browse-folder")(browse_folder)
    routes.get("/workflow-browser/api/check-folder")(check_folder)
    routes.get("/workflow-browser/api/workflows")(list_workflows)
    routes.post("/workflow-browser/api/workflows")(create_workflow)
    routes.post("/workflow-browser/api/workflows/save-current")(save_current_workflow)
    routes.get("/workflow-browser/api/thumbnails/{filename}")(serve_thumbnail)
    routes.get("/workflow-browser/api/workflows/{id}")(get_workflow)
    routes.put("/workflow-browser/api/workflows/{id}")(update_workflow)
    routes.delete("/workflow-browser/api/workflows/{id}")(delete_workflow)
    routes.post("/workflow-browser/api/workflows/{id}/thumbnail")(upload_thumbnail)
    routes.delete("/workflow-browser/api/workflows/{id}/thumbnail")(delete_thumbnail)
