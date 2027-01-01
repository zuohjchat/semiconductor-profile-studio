"""Derive authorized summaries directly from the same snapshot as the index."""
from __future__ import annotations

import json
import math
import re
from decimal import Decimal

from fastapi import HTTPException

from .knowledge_service import KnowledgeService, _format_module, _format_template
from .module_visibility import MODULE_VERSIONS
from .service import _format_drawing


# Filter in SQLite before parsing any document or computing counts. No candidates.
_QUERIES = {
    "module": MODULE_VERSIONS,
    "drawing": """SELECT m.*, p.name AS project_name, p.tech_tag
                  FROM profile_drawings m JOIN profile_projects p ON p.id=m.project_id AND p.owner=m.owner
                  WHERE m.owner = :owner""",
    "template": """SELECT m.* FROM profile_templates m WHERE (m.owner = :owner OR m.scope = 'site')""",
}


def _assets(conn, owner, kind, asset_id=None, version=None):
    sql = _QUERIES[kind]
    sql += " AND m.id = :id" if asset_id else " ORDER BY m.updated_at DESC, m.id"
    for item in conn.execute(sql, {"owner": owner, "id": asset_id, "version": version}):
        row = dict(item)
        if kind == "module":
            ver = dict(row, id=row["version_id"], created_at=row["version_date"])
            info = _format_module(row, [ver])
            source = info["versions"][0]
            number = row["ver_num"]
        elif kind == "drawing":
            info = _format_drawing(row, include_doc=False)
            source = json.loads(row["working_json"])
            number = row["current_rev_num"]
        else:
            info = _format_template(row, include_doc=True)
            source = info.pop("document")
            number = row["source_rev_num"] or 1
        yield info, source, number


_UNITS = {"a": ("length", Decimal("0.1")), "å": ("length", Decimal("0.1")), "nm": ("length", 1),
          "um": ("length", 1000), "μm": ("length", 1000), "µm": ("length", 1000),
          "deg": ("angle", 1), "ratio": ("ratio", 1), "v": ("voltage", 1), "kv": ("voltage", 1000)}
_SUFFIX = re.compile(r"(?<![\d.\-])(\d+(?:\.\d+)?)(?:\s*[-–~至]\s*(\d+(?:\.\d+)?))?\s*(nm|um|μm|µm|å|a|deg|ratio|kv|v)$", re.I)
_VOLTAGE = re.compile(r"(?<![\d.\-])(\d+(?:\.\d+)?)\s*(kv|v)(?![a-z])", re.I)


def _unit(value):
    return _UNITS.get(str(value).casefold())


def _range(value):
    unit = _unit(value.get("unit"))
    if not unit:
        return None
    dim, scale = unit
    lo, hi, point = (value.get(k) for k in ("min", "max", "nominal"))
    if lo is None or hi is None:
        lo = hi = point
    if not all(type(x) is int or (type(x) is float and math.isfinite(x)) for x in (lo, hi)) or lo > hi:
        return None
    return dim, Decimal(str(lo)) * scale, Decimal(str(hi)) * scale


def _limits(q, low, high, unit):
    suffix = _SUFFIX.search(q)
    if suffix and low is None and high is None:
        a, b, unit = suffix.groups()
        low, high = float(a), float(b or a)
        q = q[:suffix.start()].strip()
    if low is None and high is None:
        return q, None
    if (not _unit(unit) or any(x is not None and not math.isfinite(x) for x in (low, high))
            or (low is not None and high is not None and low > high)):
        raise HTTPException(422, "請提供正確單位與遞增的規格區間")
    dim, scale = _unit(unit)
    return q, (dim, Decimal(str(low)) * scale if low is not None else Decimal("-Infinity"),
               Decimal(str(high)) * scale if high is not None else Decimal("Infinity"))


def _mapping(x):
    return x if isinstance(x, dict) else {}


def _card(kind, info, source, version, q="", limits=None, spec="", filters=None, voltage=None):
    nodes = source.get("nodes") or {}
    boards = {key: board["id"] for board in source.get("artboards", []) for key in board["nodeIds"]}
    conditions = [info.get(k) for k in ("techTag", "category", "description") if info.get(k)]
    tags = [info["name"], info.get("projectName", ""), *conditions]
    specs, locations, materials, structures, dependencies, missing = [], [], [], [], [], []
    for tag in tags:
        for number, unit in _VOLTAGE.findall(tag):
            specs.append(("標籤", "voltage", {"nominal": float(number), "unit": unit}))
    for node in nodes.values() if isinstance(nodes, dict) else nodes:
        loc = str(node.get("id", "?"))
        loc = f"{boards[loc]}/{loc}" if loc in boards else loc
        locations.append(loc)
        materials.extend(str(node[k]) for k in ("mat", "oxideMat", "fillMat", "lowerFillMat") if node.get(k))
        structures.extend(str(node[k]) for k in ("name", "roleTag", "type") if node.get(k))
        ref = _mapping(node.get("moduleRef"))
        if ref:
            dependencies.append(f"{ref.get('moduleId')} v{ref.get('versionNum')}")
        for key in ("parentId", "targetNodeId"):
            if node.get(key):
                dependencies.append(f"{loc} → {node[key]}")
        for field, raw in _mapping(node.get("specs")).items():
            val = _mapping(raw)
            if val.get("sharedVarId"):
                var = str(val["sharedVarId"])
                dependencies.append(var)
                val = _mapping(source.get("sharedSpecs", {}).get(var))
            specs.append((loc, field, val))
    for binding in source.get("bindings") or []:
        if not binding.get("detached"):
            dependencies.append(f"{binding.get('sourceId')} → {binding.get('targetId')}")
    params = _mapping(source.get("paramsSchema"))
    defaults = _mapping(source.get("defaults"))
    for key, raw in params.items():
        val = dict(_mapping(raw))
        if defaults.get(key) is not None:
            val["nominal"] = defaults[key]
        specs.append(("params", key, val))
    searchable = [*tags, *structures, *materials, *params, *(key for _, key, _ in specs)]
    fields = {"material": materials, "structure": structures, "platform": [info.get("techTag", "")],
              "station": tags}
    reasons = []
    for label, term in [*(filters or {}).items(), *(("搜尋", t) for t in q.split())]:
        if term:
            hit = next((s for s in fields.get(label, searchable) if term.casefold() in s.casefold()), None)
            if hit is None:
                return None
            reasons.append(f"{label} · {hit}")
    matched = []
    values = []
    voltage_match = False
    for loc, key, val in specs:
        interval = _range(val)
        if not interval:
            missing.append(f"{loc}/{key} 工程值或單位")
            continue
        original = " ".join(f"{k}={val[k]}" for k in ("min", "nominal", "max") if val.get(k) is not None)
        description = f"{loc}/{key} {original} {val['unit']}"
        values.append(description)
        dim, lower, upper = interval
        if voltage is not None and dim == "voltage" and lower <= voltage <= upper:
            voltage_match = True
            reasons.append(f"耐壓 · {description}")
        if spec and spec.casefold() != key.casefold():
            continue
        if limits and (dim != limits[0] or upper < limits[1] or lower > limits[2]):
            continue
        match = "規格"
        if limits:
            match = "完全符合" if limits[1] <= lower and upper <= limits[2] else "區間重疊"
        matched.append(f"{match} · {description}")
    if voltage is not None and not voltage_match:
        return None
    if limits or spec:
        if not matched:
            return None
        reasons.extend(matched)
    if not values:
        missing.append("工程規格")
    if not conditions:
        missing.append("適用條件")
    return {"id": info["id"], "name": info["name"], "kind": kind, "version": version,
            "etag": info.get("workingEtag"), "reasons": reasons or ["可讀資產"],
            "parameters": list(params), "dependencies": list(dict.fromkeys(dependencies)),
            "locations": locations, "conditions": conditions, "missing": missing, "values": values}


def resolve_source(svc: KnowledgeService, owner, kind, asset_id, version, etag=None):
    if kind in _QUERIES and asset_id and version > 0:
        with svc.repo._connect() as conn:
            for info, source, number in _assets(conn, owner, kind, asset_id, version):
                if number != version or (kind == "drawing" and info["workingEtag"] != etag):
                    raise HTTPException(409, "來源已變更，請重新搜尋")
                return {"card": _card(kind, info, source, number), "source": source}
    raise HTTPException(404, "無可用來源")


def search(svc, owner, q, spec, low, high, unit, cards_only, voltage="", **filters):
    q, limits = _limits(q.strip(), low, high, unit)
    expected = None
    if voltage:
        parsed = _VOLTAGE.fullmatch(voltage.strip())
        if not parsed:
            raise HTTPException(422, "請以 V 或 kV 指定耐壓")
        expected = Decimal(parsed[1]) * _unit(parsed[2])[1]
    result = {"cards": [], "count": 0}
    with svc.repo._connect() as conn:
        conn.execute("BEGIN")
        for kind in _QUERIES:
            items = []
            if not cards_only:
                result[kind + "s"] = items
            for info, source, version in _assets(conn, owner, kind):
                card = _card(kind, info, source, version, q, limits, spec, filters, expected)
                if card:
                    result["count"] += 1
                    if len(items) < 20:
                        items.append(info if not cards_only else None)
                        result["cards"].append(card)
    return result
