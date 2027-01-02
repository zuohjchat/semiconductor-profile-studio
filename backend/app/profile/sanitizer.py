"""Whitelist-based sanitizer for publishing Profile Studio drawings to Site Public Gallery."""
from __future__ import annotations

import hashlib
import json
import re
from typing import Any

SENSITIVE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("機密/內部關鍵字", re.compile(r"(confidential|secret|internal\s+only|機密|內部|僅供內部|不可外流)", re.I)),
    ("客戶/專案敏感代碼", re.compile(r"(customer|client|客戶|wafer\s*#?|lot\s*#?\w+|fab\s*\d+)", re.I)),
    ("本機檔案路徑", re.compile(r"([a-zA-Z]:\\|\\\\[\w.-]+\\|/Users/|/home/)")),
    ("外部或腳本連結", re.compile(r"(https?://|javascript:|<script|data:image/)", re.I)),
]

ALLOWED_ARTBOARD_KEYS = {
    "id", "name", "subtitle", "width", "height", "scaleMode", "styleOverrides", "nodeIds",
}
ALLOWED_NODE_BASE_KEYS = {
    "id", "type", "name", "parentId", "visible", "locked", "roleTag", "specs",
}
ALLOWED_NODE_TYPE_KEYS: dict[str, set[str]] = {
    "layer": {"x", "y", "w", "h", "mat", "label", "thin", "physicalSpec"},
    "trench": {
        "x", "y", "w", "h", "taper", "radius", "oxideThick", "bottomEtch", "splitPoly",
        "stepped", "oxideMat", "fillMat", "lowerFillMat", "fillHeightRatio", "removedFilmRegions",
    },
    "branch": {"originX", "originY", "angleDeg", "length", "entryW", "tipW", "lockMode", "oxideThick", "oxideMat", "fillMat", "attachTrenchId"},
    "implant": {"x", "y", "w", "h", "radius", "mat", "label"},
    "path": {"anchors", "closed", "mat", "strokeOnly", "label"},
    "group": {"childIds", "collapsed"},
    "arrowGroup": {"x", "y", "w", "h", "count", "label"},
    "callout": {"x", "y", "tx", "ty", "text", "targetNodeId"},
    "dimension": {
        "x1", "y1", "x2", "y2", "label", "targetNodeId", "secondaryTargetNodeId",
        "targetParam", "featureKind", "location", "autoSync",
        "dimNumber", "manualNumber", "dimGroupId", "labelX", "labelY",
        "manualLabelPos", "manualLabelText", "displayName", "showName",
        "precision", "status", "statusReason", "autoKey",
    },
    "insetZoom": {"x", "y", "w", "h", "viewX", "viewY", "viewW", "viewH", "zoom", "label"},
    "breakLine": {"x1", "y1", "x2", "y2", "orientation", "amplitude"},
    "sectionLine": {"x1", "y1", "x2", "y2", "label", "kind"},
}


def public_text(value: str) -> str:
    if re.search(r"data\s*:|base64,|<image\b|<svg\b|[A-Za-z]:[\\/]|\\\\|/(home|Users)/", value, re.I):
        return "[已移除來源]"
    return value


def _scalars(obj, keys):
    return {k: obj[k] for k in keys if k in obj and isinstance(obj[k], (str, bool, int, float))}


def _anchor(a):
    clean = _scalars(a, ("x", "y", "smooth"))
    for key in ("inHandle", "outHandle"):
        if isinstance(a.get(key), dict):
            clean[key] = _scalars(a[key], ("x", "y"))
    return clean


def _redact(value):
    if isinstance(value, dict):
        return {public_text(k): _redact(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_redact(v) for v in value]
    return public_text(value) if isinstance(value, str) else value


def _scan_text_warnings(value: Any, location: str, warnings: list[dict[str, str]]) -> None:
    if isinstance(value, str):
        for label, pat in SENSITIVE_PATTERNS:
            if pat.search(value):
                warnings.append({"location": location, "reason": label, "excerpt": value[:80]})
    elif isinstance(value, dict):
        for k, v in value.items():
            _scan_text_warnings(v, f"{location}.{k}", warnings)
    elif isinstance(value, list):
        for idx, item in enumerate(value):
            _scan_text_warnings(item, f"{location}[{idx}]", warnings)


def _clean_specs(raw_specs: Any) -> dict[str, Any] | None:
    if not isinstance(raw_specs, dict):
        return None
    out: dict[str, Any] = {}
    for k, sp in raw_specs.items():
        if not isinstance(sp, dict):
            continue
        cleaned = _scalars(sp, ("nominal", "min", "max", "unit", "sharedVarId"))
        if "unit" in cleaned:
            cleaned["provenance"] = {"source": "synthetic_template"}
            out[k] = cleaned
    return out or None


def _clean_artboards(
    raw_artboards: list[Any], raw_nodes: dict[str, Any], selected_set: set[Any], removed_items: list[str],
    hidden_dim_groups: set[str] | None = None,
) -> tuple[list[dict[str, Any]], set[str]]:
    clean_artboards: list[dict[str, Any]] = []
    kept_node_ids: set[str] = set()
    hidden_groups = hidden_dim_groups or set()
    for ab in raw_artboards:
        if not isinstance(ab, dict):
            continue
        ab_id = ab.get("id")
        if ab_id not in selected_set:
            removed_items.append(f"未選取畫板：{ab.get('name', ab_id)}")
            continue
        if ab.get("referenceImage"):
            removed_items.append(f"畫板「{ab.get('name', ab_id)}」的參考底圖 / SEM 影像")
        ab_node_ids: list[str] = []
        for nid in ab.get("nodeIds") or []:
            node = raw_nodes.get(nid)
            if not isinstance(node, dict):
                continue
            if node.get("visible") is False or (node.get("type") == "dimension" and node.get("dimGroupId") in hidden_groups):
                removed_items.append(f"隱藏物件：{node.get('name', nid)}")
                continue
            ab_node_ids.append(nid)
            kept_node_ids.add(nid)
        clean_ab = _scalars(ab, ALLOWED_ARTBOARD_KEYS)
        if clean_ab.get("scaleMode") == "calibrated":
            clean_ab["scaleMode"] = "schematic"
        if isinstance(ab.get("styleOverrides"), dict):
            clean_ab["styleOverrides"] = _scalars(ab["styleOverrides"], (
                "fontFamily", "fontSize", "strokeWidth", "showLegend", "nonUniformHint",
            ))
        clean_ab["nodeIds"] = ab_node_ids
        clean_artboards.append(clean_ab)
    return clean_artboards, kept_node_ids


def _clean_nodes(
    raw_nodes: dict[str, Any], kept_node_ids: set[str], removed_items: list[str], review_warnings: list[dict[str, str]],
) -> dict[str, Any]:
    clean_nodes: dict[str, Any] = {}
    for nid in kept_node_ids:
        orig = raw_nodes[nid]
        ntype = orig.get("type", "")
        if orig.get("moduleRef"):
            removed_items.append(f"私有模組引用連結：{orig.get('name', nid)}（已轉為獨立結構）")
        if isinstance(orig.get("provenance"), dict) and orig["provenance"].get("note"):
            removed_items.append(f"私人來源備註：{orig.get('name', nid)}")
        allowed_keys = ALLOWED_NODE_BASE_KEYS | ALLOWED_NODE_TYPE_KEYS.get(ntype, set())
        cleaned = _scalars(orig, allowed_keys)
        if cs := _clean_specs(orig.get("specs")):
            cleaned["specs"] = cs
        if ntype == "path":
            cleaned["anchors"] = [_anchor(a) for a in orig.get("anchors", []) if isinstance(a, dict)]
        if ntype == "trench" and isinstance(orig.get("removedFilmRegions"), list):
            cleaned["removedFilmRegions"] = [r for r in orig["removedFilmRegions"] if r in ("left", "right", "bottom")]
        if ntype == "group":
            cleaned["childIds"] = [c for c in orig.get("childIds", []) if c in kept_node_ids]
        if ntype in ("callout", "dimension") and cleaned.get("targetNodeId") not in kept_node_ids:
            cleaned.pop("targetNodeId", None)
        if ntype == "branch" and cleaned.get("attachTrenchId") not in kept_node_ids:
            cleaned["attachTrenchId"] = None
        cleaned["provenance"] = {"source": "synthetic_template"}
        clean_nodes[nid] = cleaned
        _scan_text_warnings(
            {"name": cleaned.get("name"), "label": cleaned.get("label"), "text": cleaned.get("text")},
            f"物件「{cleaned.get('name', nid)}」",
            review_warnings,
        )
    return clean_nodes


def sanitize_for_public_publish(
    doc: dict[str, Any],
    selected_artboard_ids: list[str] | None = None,
    public_name: str | None = None,
) -> dict[str, Any]:
    """Rebuild an independent, whitelist-sanitized copy suitable for Site Public Gallery."""
    removed_items: list[str] = []
    review_warnings: list[dict[str, str]] = []
    raw_artboards = doc.get("artboards") if isinstance(doc.get("artboards"), list) else []
    selected_set = set(selected_artboard_ids) if selected_artboard_ids else {a.get("id") for a in raw_artboards}
    raw_nodes = doc.get("nodes") if isinstance(doc.get("nodes"), dict) else {}

    raw_dim_groups = doc.get("dimensionGroups") if isinstance(doc.get("dimensionGroups"), list) else []
    hidden_dim_groups = {g.get("id") for g in raw_dim_groups if isinstance(g, dict) and g.get("visible") is False and isinstance(g.get("id"), str)}
    clean_artboards, kept_node_ids = _clean_artboards(raw_artboards, raw_nodes, selected_set, removed_items, hidden_dim_groups)
    if not clean_artboards:
        raise ValueError("至少必須選取一個有效畫板才能發布")
    clean_nodes = _clean_nodes(raw_nodes, kept_node_ids, removed_items, review_warnings)

    raw_comps = doc.get("components") if isinstance(doc.get("components"), list) else []
    if raw_comps:
        removed_items.append(f"個人未用元件庫（共 {len(raw_comps)} 個）")
    if isinstance(doc.get("processFlow"), dict):
        step_cnt = len(doc["processFlow"].get("steps") or [])
        removed_items.append(f"私有製程站表與快照（共 {step_cnt} 站，已於公版完全剝離）")
    if isinstance(doc.get("designChecks"), list) and doc["designChecks"]:
        removed_items.append(f"私有設計規格檢查規則（共 {len(doc['designChecks'])} 條，已於公版完全剝離）")
    raw_bindings = doc.get("bindings") if isinstance(doc.get("bindings"), list) else []
    clean_bindings = [
        _scalars(b, ("id", "sourceId", "targetId", "edgeSegmentId", "offset", "constraint", "detached")) for b in raw_bindings
        if isinstance(b, dict) and b.get("sourceId") in kept_node_ids and b.get("targetId") in kept_node_ids
    ]
    sanitized: dict[str, Any] = {
        "schemaVersion": doc.get("schemaVersion", "1.0.0"),
        "id": doc.get("id", "public_template"),
        "name": (public_name or doc.get("name") or "Public_Example").strip()[:120],
        "updatedAt": doc.get("updatedAt", ""),
        "pubStyle": doc.get("pubStyle", "corporate"),
        "activeArtboardId": clean_artboards[0]["id"],
        "artboards": clean_artboards,
        "nodes": clean_nodes,
        "bindings": clean_bindings,
        "components": [],
        "provenance": {"source": "synthetic_template"},
    }
    if isinstance(doc.get("sharedSpecs"), dict) and doc["sharedSpecs"]:
        sanitized["sharedSpecs"] = {
            k: _scalars(v, ("id", "name", "unit", "nominal", "min", "max"))
            for k, v in doc["sharedSpecs"].items() if isinstance(v, dict)
        }
    clean_dim_groups = [
        _scalars(g, ("id", "name", "visible", "color", "order"))
        for g in raw_dim_groups if isinstance(g, dict) and g.get("visible") is not False and isinstance(g.get("id"), str)
    ]
    if clean_dim_groups:
        sanitized["dimensionGroups"] = clean_dim_groups
    _scan_text_warnings(sanitized["name"], "文件名稱", review_warnings)
    sanitized = _redact(sanitized)
    canonical = json.dumps(sanitized, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return {
        "sanitizedDocument": sanitized,
        "removedItems": removed_items,
        "reviewWarnings": review_warnings,
        "previewHash": hashlib.sha256(canonical.encode("utf-8")).hexdigest(),
        "summary": {
            "artboardCount": len(clean_artboards),
            "nodeCount": len(clean_nodes),
            "removedCount": len(removed_items),
            "warningCount": len(review_warnings),
        },
    }


def public_module(version: dict) -> dict:
    """Apply the same node and binding rules before persisting or indexing site modules."""
    nodes = {n["id"]: n for n in version["nodes"] if isinstance(n.get("id"), str)}
    doc = sanitize_for_public_publish({
        "artboards": [{"id": "module", "nodeIds": list(nodes)}],
        "nodes": nodes, "bindings": version["bindings"],
    })["sanitizedDocument"]
    schema = {
        k: _scalars(v, ("name", "type", "min", "max", "unit", "default", "step", "label", "nominal"))
        for k, v in version["paramsSchema"].items() if isinstance(v, dict)
    }
    return _redact({
        **version, "nodes": [doc["nodes"][k] for k in doc["artboards"][0]["nodeIds"]],
        "bindings": doc["bindings"], "thumbnailSvg": "", "paramsSchema": schema,
        "defaults": _scalars(version["defaults"], version["defaults"]),
    })
