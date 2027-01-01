"""Thin MCP (Model Context Protocol) stdio server for Semiconductor Profile Studio.

Forwards all tool calls to the existing FastAPI `/api/profile/*` endpoints so external
AI agents (such as GitHub Copilot CLI) share the exact same permissions, Headless Core,
and isolated AI Candidate workflow — never directly mutating working drawings or bypassing auth.

Usage:
    uv run --directory backend python -m app.profile.mcp_server
Environment variables:
    PROFILE_STUDIO_URL     Loopback URL of a local demo (default: http://127.0.0.1:8000)

Enterprise forwarding requires a separately approved delegated identity and is disabled.
"""
from __future__ import annotations

import json
import os
import sys
from typing import Any
from urllib.parse import quote, urlsplit

import httpx

PROTOCOL_VERSION = "2024-11-05"
SERVER_INFO = {"name": "semiconductor-profile-studio-mcp", "version": "1.1.2"}

TOOLS: list[dict[str, Any]] = [
    {
        "name": "profile_list_capabilities",
        "description": "Discover available Profile Studio Semantic Commands and JSON Schemas.",
        "inputSchema": {"type": "object", "properties": {}, "additionalProperties": False},
    },
    {
        "name": "profile_list_drawings",
        "description": "List authorized projects and drawings the current user can read.",
        "inputSchema": {
            "type": "object",
            "properties": {"query": {"type": "string", "description": "Optional search keyword"}},
            "additionalProperties": False,
        },
    },
    {
        "name": "profile_get_drawing",
        "description": "Read an authorized drawing including its workingEtag, artboards, nodes, and engineering specs.",
        "inputSchema": {
            "type": "object",
            "properties": {"drawingId": {"type": "string", "description": "Target drawing ID"}},
            "required": ["drawingId"],
            "additionalProperties": False,
        },
    },
    {
        "name": "profile_search_modules",
        "description": "Search reusable active Process Modules and their versioned parameter defaults.",
        "inputSchema": {
            "type": "object",
            "properties": {"query": {"type": "string", "description": "Optional search keyword"}},
            "additionalProperties": False,
        },
    },
    {
        "name": "profile_create_target_drawing",
        "description": "Create a new blank target drawing in an authorized project for submitting AI candidates.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "projectId": {"type": "string", "description": "Authorized project ID"},
                "name": {"type": "string", "description": "New drawing name"},
                "note": {"type": "string", "description": "Optional initial note"},
            },
            "required": ["projectId", "name"],
            "additionalProperties": False,
        },
    },
    {
        "name": "profile_submit_candidate",
        "description": (
            "Submit SemanticCommand[] against baseEtag to produce an isolated AI Candidate. "
            "Validates geometry & provenance protection via the shared TypeScript core; never modifies the working drawing directly."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "drawingId": {"type": "string", "description": "Target drawing ID"},
                "baseEtag": {"type": "string", "description": "Current workingEtag of the drawing"},
                "commands": {"type": "array", "items": {"type": "object"}, "description": "SemanticCommand[] batch"},
                "requestId": {"type": "string", "description": "Optional idempotency key"},
            },
            "required": ["drawingId", "baseEtag", "commands"],
            "additionalProperties": False,
        },
    },
    {
        "name": "profile_get_candidate_preview",
        "description": "Retrieve diff summary and resulting candidate document for a submitted AI candidate.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "drawingId": {"type": "string"},
                "candidateId": {"type": "string"},
            },
            "required": ["drawingId", "candidateId"],
            "additionalProperties": False,
        },
    },
]


def _blank_doc(name: str) -> dict[str, Any]:
    return {
        "schemaVersion": "1.0.0",
        "id": "doc_ai_target",
        "name": name,
        "updatedAt": "2027-01-01T00:00:00.000Z",
        "pubStyle": "corporate",
        "activeArtboardId": "ab_1",
        "artboards": [
            {
                "id": "ab_1",
                "name": "AI Draft",
                "subtitle": "A-A'",
                "width": 840,
                "height": 520,
                "scaleMode": "engineering_schematic",
                "nodeIds": [],
            }
        ],
        "nodes": {},
        "bindings": [],
        "components": [],
        "provenance": {"source": "ai_candidate", "note": "External MCP target"},
    }


class ProfileMcpBridge:
    def __init__(self, base_url: str | None = None, client: httpx.Client | None = None):
        self.base_url = (base_url or os.getenv("PROFILE_STUDIO_URL", "http://127.0.0.1:8000")).rstrip("/")
        url = urlsplit(self.base_url)
        if (url.scheme != "http" or url.hostname not in {"127.0.0.1", "localhost", "::1"}
                or url.username is not None or url.password is not None or url.path or url.query or url.fragment):
            raise ValueError("MCP supports only a loopback Profile Studio demo URL")
        self._client = client or httpx.Client(base_url=self.base_url, timeout=30.0, trust_env=False)

    def _req(self, method: str, path: str, *, params: dict | None = None, body: dict | None = None) -> dict[str, Any]:
        res = self._client.request(method, path, params=params, json=body, headers={"Origin": self.base_url}, follow_redirects=False)
        data = res.json() if res.headers.get("content-type", "").startswith("application/json") else {"raw": res.text}
        if res.status_code >= 400:
            return {"ok": False, "status": res.status_code, "error": data}
        return {"ok": True, "status": res.status_code, "data": data}

    def call_tool(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        if name == "profile_list_capabilities":
            return self._req("GET", "/api/profile/schema/commands")
        if name == "profile_list_drawings":
            q = str(args.get("query") or "")
            projs = self._req("GET", "/api/profile/projects")
            drws = self._req("GET", "/api/profile/drawings", params={"q": q} if q else None)
            if not drws["ok"]:
                return drws
            return {"ok": True, "data": {"projects": projs.get("data", {}).get("items", []), "drawings": drws["data"].get("items", [])}}
        if name == "profile_get_drawing":
            return self._req("GET", f"/api/profile/drawings/{quote(args['drawingId'], safe='')}")
        if name == "profile_search_modules":
            q = str(args.get("query") or "")
            return self._req("GET", "/api/profile/modules", params={"q": q} if q else None)
        if name == "profile_create_target_drawing":
            return self._req("POST", "/api/profile/drawings", body={
                "projectId": args["projectId"],
                "name": args["name"],
                "document": _blank_doc(args["name"]),
                "note": args.get("note") or "External AI Agent target",
            })
        if name == "profile_submit_candidate":
            payload: dict[str, Any] = {
                "baseEtag": args["baseEtag"],
                "commands": args["commands"],
            }
            if args.get("requestId"):
                payload["requestId"] = args["requestId"]
            return self._req("POST", f"/api/profile/drawings/{quote(args['drawingId'], safe='')}/commands", body=payload)
        if name == "profile_get_candidate_preview":
            return self._req("GET", f"/api/profile/drawings/{quote(args['drawingId'], safe='')}/candidates/{quote(args['candidateId'], safe='')}")
        return {"ok": False, "error": {"detail": f"Unknown tool: {name}"}}

    def handle_jsonrpc(self, msg: dict[str, Any]) -> dict[str, Any] | None:
        method = msg.get("method")
        req_id = msg.get("id")
        params = msg.get("params") or {}
        if method == "notifications/initialized":
            return None
        if method == "initialize":
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "protocolVersion": PROTOCOL_VERSION,
                    "capabilities": {"tools": {}},
                    "serverInfo": SERVER_INFO,
                },
            }
        if method == "tools/list":
            return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
        if method == "tools/call":
            tool_name = params.get("name", "")
            tool_args = params.get("arguments") or {}
            result = self.call_tool(tool_name, tool_args)
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False, indent=2)}],
                    "isError": not result.get("ok", False),
                },
            }
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {"code": -32601, "message": f"Method not found: {method}"},
        }


def run_stdio() -> None:
    bridge = ProfileMcpBridge()
    for line in sys.stdin:
        text = line.strip()
        if not text:
            continue
        try:
            msg = json.loads(text)
            reply = bridge.handle_jsonrpc(msg)
        except Exception as exc:
            reply = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": str(exc)}}
        if reply is not None:
            sys.stdout.write(json.dumps(reply, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    run_stdio()
