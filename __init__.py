"""ComfyUI Workflow Browser — browse, search, and load shared workflows."""

import os
import server as comfy_server
from aiohttp import web
import nodes
from . import server as wb_server

NODE_CLASS_MAPPINGS = {}
__all__ = ["NODE_CLASS_MAPPINGS"]

workspace_path = os.path.dirname(__file__)
dist_path = os.path.join(workspace_path, "dist", "workflow_browser")

# Register REST API routes (backend — unchanged from legacy)
try:
    wb_server.register_routes(comfy_server.PromptServer.instance.routes)
    wb_server.get_db()
    print("[Workflow Browser] REST API routes registered.")
except Exception as e:
    print(f"[Workflow Browser] Failed to register routes: {e}")

# Serve the built React app from dist/
if os.path.exists(dist_path):
    comfy_server.PromptServer.instance.app.add_routes(
        [web.static("/workflow_browser/", dist_path)]
    )

    project_name = os.path.basename(workspace_path)
    try:
        from comfy_config import config_parser

        project_config = config_parser.extract_node_configuration(workspace_path)
        project_name = project_config.project.name
    except Exception:
        pass

    nodes.EXTENSION_WEB_DIRS[project_name] = os.path.join(workspace_path, "dist")
    print(f"[Workflow Browser] Serving React UI from {dist_path}")
else:
    print("[Workflow Browser] dist/ not found — run 'npm run build' in ui/")
