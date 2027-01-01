"""SQLite repository for Phase 2 Wave 2 templates, public gallery, and versioned Process Modules."""
from __future__ import annotations

from contextlib import contextmanager
import json
from pathlib import Path
import sqlite3
from typing import Any

KNOWLEDGE_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS profile_templates (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT 'personal',
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    tech_tag TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'general',
    snapshot_json TEXT NOT NULL,
    thumbnail_svg TEXT NOT NULL DEFAULT '',
    source_drawing_id TEXT,
    source_rev_num INTEGER,
    node_count INTEGER NOT NULL DEFAULT 0,
    artboard_count INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_templates_scope ON profile_templates(scope, owner, updated_at DESC);

CREATE TABLE IF NOT EXISTS profile_modules (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    scope TEXT NOT NULL DEFAULT 'personal',
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    tech_tag TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    latest_ver_num INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_modules_scope ON profile_modules(scope, owner, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS profile_module_versions (
    id TEXT PRIMARY KEY,
    module_id TEXT NOT NULL,
    owner TEXT NOT NULL,
    ver_num INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    params_schema_json TEXT NOT NULL DEFAULT '{}',
    defaults_json TEXT NOT NULL DEFAULT '{}',
    nodes_json TEXT NOT NULL,
    bindings_json TEXT NOT NULL DEFAULT '[]',
    thumbnail_svg TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    UNIQUE(module_id, ver_num),
    FOREIGN KEY(module_id) REFERENCES profile_modules(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_mod_ver ON profile_module_versions(module_id, ver_num DESC);
"""


class KnowledgeRepository:
    def __init__(self, db_path: Path):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as conn:
            conn.executescript(KNOWLEDGE_SCHEMA_SQL)

    @contextmanager
    def _connect(self, write: bool = False):
        conn = sqlite3.connect(str(self.db_path), timeout=15.0, isolation_level=None if write else "")
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        if write:
            conn.execute("BEGIN IMMEDIATE")
        try:
            yield conn
            if write:
                if conn.in_transaction:
                    conn.execute("COMMIT")
            else:
                conn.commit()
        except Exception:
            if write:
                if conn.in_transaction:
                    conn.execute("ROLLBACK")
            else:
                conn.rollback()
            raise
        finally:
            conn.close()

    # ---------- Templates & Site Public Gallery ----------

    def list_templates(self, owner: str, scope: str = "all", query: str = "") -> list[dict]:
        clauses: list[str] = []
        params: list[object] = []
        if scope == "personal":
            clauses.append("scope = 'personal' AND owner = ?")
            params.append(owner)
        elif scope == "site":
            clauses.append("scope = 'site'")
        else:
            clauses.append("(scope = 'site' OR owner = ?)")
            params.append(owner)
        if query:
            like = f"%{query.lower()}%"
            clauses.append("(LOWER(name) LIKE ? OR LOWER(tech_tag) LIKE ? OR LOWER(description) LIKE ?)")
            params.extend([like, like, like])
        sql = f"""
            SELECT id, owner, scope, name, description, tech_tag, category, thumbnail_svg,
                   node_count, artboard_count, created_at, updated_at
            FROM profile_templates WHERE {' AND '.join(clauses)}
            ORDER BY updated_at DESC
        """
        with self._connect() as conn:
            return [dict(r) for r in conn.execute(sql, params).fetchall()]

    def get_template(self, owner: str, template_id: str) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM profile_templates WHERE id = ? AND (scope = 'site' OR owner = ?)",
                (template_id, owner),
            ).fetchone()
            return dict(row) if row else None

    def insert_template(self, row: dict) -> dict:
        with self._connect(write=True) as conn:
            conn.execute(
                """INSERT INTO profile_templates
                   (id, owner, scope, name, description, tech_tag, category, snapshot_json, thumbnail_svg,
                    source_drawing_id, source_rev_num, node_count, artboard_count, created_at, updated_at)
                   VALUES (:id, :owner, :scope, :name, :description, :tech_tag, :category, :snapshot_json, :thumbnail_svg,
                           :source_drawing_id, :source_rev_num, :node_count, :artboard_count, :created_at, :updated_at)""",
                row,
            )
        return row

    def delete_template(self, owner: str, template_id: str) -> bool:
        with self._connect(write=True) as conn:
            cur = conn.execute("DELETE FROM profile_templates WHERE id = ? AND owner = ?", (template_id, owner))
            return cur.rowcount > 0

    # ---------- Versioned Process Modules ----------

    def list_modules(self, owner: str, include_delisted: bool = False, query: str = "") -> list[dict]:
        clauses = ["(scope = 'site' OR owner = ?)"]
        params: list[object] = [owner]
        if not include_delisted:
            clauses.append("status = 'active'")
        if query:
            like = f"%{query.lower()}%"
            clauses.append("(LOWER(name) LIKE ? OR LOWER(tech_tag) LIKE ? OR LOWER(description) LIKE ?)")
            params.extend([like, like, like])
        sql = f"SELECT * FROM profile_modules WHERE {' AND '.join(clauses)} ORDER BY updated_at DESC"
        with self._connect() as conn:
            return [dict(r) for r in conn.execute(sql, params).fetchall()]

    def get_module(self, owner: str, module_id: str) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM profile_modules WHERE id = ? AND (scope = 'site' OR owner = ?)",
                (module_id, owner),
            ).fetchone()
            return dict(row) if row else None

    def list_module_versions(self, module_id: str) -> list[dict]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM profile_module_versions WHERE module_id = ? ORDER BY ver_num DESC",
                (module_id,),
            ).fetchall()
            return [dict(r) for r in rows]

    def get_module_version(self, module_id: str, ver_num: int) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM profile_module_versions WHERE module_id = ? AND ver_num = ?",
                (module_id, ver_num),
            ).fetchone()
            return dict(row) if row else None

    def create_module(self, mod: dict, ver: dict) -> dict:
        with self._connect(write=True) as conn:
            conn.execute(
                """INSERT INTO profile_modules
                   (id, owner, scope, name, description, tech_tag, status, latest_ver_num, created_at, updated_at)
                   VALUES (:id, :owner, :scope, :name, :description, :tech_tag, :status, :latest_ver_num, :created_at, :updated_at)""",
                mod,
            )
            conn.execute(
                """INSERT INTO profile_module_versions
                   (id, module_id, owner, ver_num, note, params_schema_json, defaults_json, nodes_json, bindings_json, thumbnail_svg, created_at)
                   VALUES (:id, :module_id, :owner, :ver_num, :note, :params_schema_json, :defaults_json, :nodes_json, :bindings_json, :thumbnail_svg, :created_at)""",
                ver,
            )
        return mod

    def add_module_version(self, owner: str, module_id: str, ver: dict, updated_at: str) -> dict | None:
        with self._connect(write=True) as conn:
            mod = conn.execute(
                "SELECT * FROM profile_modules WHERE id = ? AND owner = ?", (module_id, owner)
            ).fetchone()
            if not mod:
                return None
            next_ver = int(mod["latest_ver_num"]) + 1
            ver_row = {**ver, "ver_num": next_ver}
            conn.execute(
                """INSERT INTO profile_module_versions
                   (id, module_id, owner, ver_num, note, params_schema_json, defaults_json, nodes_json, bindings_json, thumbnail_svg, created_at)
                   VALUES (:id, :module_id, :owner, :ver_num, :note, :params_schema_json, :defaults_json, :nodes_json, :bindings_json, :thumbnail_svg, :created_at)""",
                ver_row,
            )
            conn.execute(
                "UPDATE profile_modules SET latest_ver_num = ?, updated_at = ? WHERE id = ?",
                (next_ver, updated_at, module_id),
            )
            return ver_row

    def delist_module(self, owner: str, module_id: str, updated_at: str) -> bool:
        with self._connect(write=True) as conn:
            cur = conn.execute(
                "UPDATE profile_modules SET status = 'delisted', updated_at = ? WHERE id = ? AND owner = ?",
                (updated_at, module_id, owner),
            )
            return cur.rowcount > 0


def compute_upgrade_preview(
    doc: dict[str, Any],
    module_id: str,
    target_version: dict[str, Any],
    old_versions_by_num: dict[int, dict[str, Any]],
    instance_id: str | None = None,
) -> dict[str, Any]:
    """Compute upgrade impact & conflict report for pinned module instances in a document."""
    target_schema: dict[str, Any] = json.loads(target_version["params_schema_json"])
    target_defaults: dict[str, Any] = json.loads(target_version["defaults_json"])
    target_ver_num = int(target_version["ver_num"])

    instances: dict[str, list[dict[str, Any]]] = {}
    for node in (doc.get("nodes") or {}).values():
        mref = node.get("moduleRef")
        if not isinstance(mref, dict) or mref.get("moduleId") != module_id:
            continue
        inst_id = mref.get("instanceId")
        if instance_id and inst_id != instance_id:
            continue
        instances.setdefault(inst_id, []).append(node)

    impacts: list[dict[str, Any]] = []
    has_conflicts = False

    for inst_id, nodes in instances.items():
        ref = nodes[0]["moduleRef"]
        from_ver = int(ref.get("versionNum", 1))
        overrides: dict[str, Any] = ref.get("overrides") or {}
        old_ver = old_versions_by_num.get(from_ver)
        old_defaults: dict[str, Any] = json.loads(old_ver["defaults_json"]) if old_ver else {}

        changes: list[dict[str, Any]] = []
        preserved_overrides: dict[str, Any] = {}
        conflicts: list[dict[str, Any]] = []

        # Validate overrides against target schema
        for key, val in overrides.items():
            if target_schema and key not in target_schema:
                conflicts.append({
                    "paramKey": key, "code": "REMOVED_PARAM_KEY",
                    "reason": f"新版 v{target_ver_num} 已移除覆寫參數「{key}」", "overrideValue": val,
                })
                continue
            spec = target_schema.get(key) or {}
            expected_type = spec.get("type")
            if expected_type == "number" and not isinstance(val, (int, float)):
                conflicts.append({
                    "paramKey": key, "code": "TYPE_MISMATCH",
                    "reason": f"覆寫參數「{key}」型別不符，新版要求 number", "overrideValue": val,
                })
                continue
            if isinstance(val, (int, float)):
                if "min" in spec and val < spec["min"]:
                    conflicts.append({
                        "paramKey": key, "code": "OUT_OF_RANGE",
                        "reason": f"覆寫值 {val} 低於新版下限 {spec['min']}", "overrideValue": val,
                    })
                    continue
                if "max" in spec and val > spec["max"]:
                    conflicts.append({
                        "paramKey": key, "code": "OUT_OF_RANGE",
                        "reason": f"覆寫值 {val} 超過新版上限 {spec['max']}", "overrideValue": val,
                    })
                    continue
            preserved_overrides[key] = val

        # Diff defaults for non-overridden keys
        for key, new_val in target_defaults.items():
            old_val = old_defaults.get(key)
            if key in preserved_overrides:
                changes.append({"paramKey": key, "kind": "override_preserved", "oldValue": old_val, "newValue": new_val, "effectiveValue": preserved_overrides[key]})
            elif old_val != new_val:
                changes.append({"paramKey": key, "kind": "default_updated", "oldValue": old_val, "newValue": new_val, "effectiveValue": new_val})

        if conflicts:
            has_conflicts = True
        impacts.append({
            "instanceId": inst_id,
            "nodeIds": [n["id"] for n in nodes],
            "nodeNames": [n.get("name", n["id"]) for n in nodes],
            "fromVersion": from_ver,
            "toVersion": target_ver_num,
            "changes": changes,
            "preservedOverrides": preserved_overrides,
            "conflicts": conflicts,
            "canApply": len(conflicts) == 0,
        })

    return {
        "moduleId": module_id,
        "targetVersion": target_ver_num,
        "newDefaults": target_defaults,
        "hasConflicts": has_conflicts,
        "canApplyAll": not has_conflicts and len(impacts) > 0,
        "impacts": impacts,
    }
