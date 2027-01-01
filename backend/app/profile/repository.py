"""SQLite storage repository for Profile Studio projects, drawings, revisions, and AI candidates."""
from contextlib import contextmanager
import json
from pathlib import Path
import sqlite3

from .module_visibility import MODULE_VERSIONS, verify_modules

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS profile_projects (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    tech_tag TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_owner ON profile_projects(owner, updated_at DESC);

CREATE TABLE IF NOT EXISTS profile_drawings (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    owner TEXT NOT NULL,
    name TEXT NOT NULL,
    current_rev_num INTEGER NOT NULL DEFAULT 1,
    working_etag TEXT NOT NULL,
    working_json TEXT NOT NULL,
    thumbnail_svg TEXT NOT NULL DEFAULT '',
    node_count INTEGER NOT NULL DEFAULT 0,
    artboard_count INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY(project_id) REFERENCES profile_projects(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_drawings_owner_proj ON profile_drawings(owner, project_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS profile_revisions (
    id TEXT PRIMARY KEY,
    drawing_id TEXT NOT NULL,
    owner TEXT NOT NULL,
    rev_num INTEGER NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    snapshot_json TEXT NOT NULL,
    thumbnail_svg TEXT NOT NULL DEFAULT '',
    request_id TEXT,
    request_hash TEXT NOT NULL DEFAULT '',
    is_frozen INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE(drawing_id, rev_num),
    FOREIGN KEY(drawing_id) REFERENCES profile_drawings(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_revisions_drawing ON profile_revisions(owner, drawing_id, rev_num DESC);

CREATE TABLE IF NOT EXISTS profile_candidates (
    id TEXT PRIMARY KEY,
    drawing_id TEXT NOT NULL,
    owner TEXT NOT NULL,
    base_etag TEXT NOT NULL,
    request_id TEXT,
    request_hash TEXT NOT NULL DEFAULT '',
    commands_json TEXT NOT NULL,
    candidate_json TEXT NOT NULL,
    summary_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    FOREIGN KEY(drawing_id) REFERENCES profile_drawings(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_candidates_drawing ON profile_candidates(owner, drawing_id, created_at DESC);
"""


class ProfileRepository:
    def __init__(self, db_path: Path):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as conn:
            conn.executescript(SCHEMA_SQL)
        with self._connect(write=True) as conn:
            self._migrate(conn)

    @staticmethod
    def _migrate(conn: sqlite3.Connection) -> None:
        rev_cols = {r["name"] for r in conn.execute("PRAGMA table_info(profile_revisions)").fetchall()}
        if "is_frozen" not in rev_cols:
            conn.execute("ALTER TABLE profile_revisions ADD COLUMN is_frozen INTEGER NOT NULL DEFAULT 0")
            # Existing historical revisions older than current_rev_num are immutable snapshots.
            conn.execute(
                """UPDATE profile_revisions SET is_frozen = 1
                   WHERE rev_num < (SELECT d.current_rev_num FROM profile_drawings d WHERE d.id = profile_revisions.drawing_id)"""
            )
        if "request_hash" not in rev_cols:
            conn.execute("ALTER TABLE profile_revisions ADD COLUMN request_hash TEXT NOT NULL DEFAULT ''")
        cand_cols = {r["name"] for r in conn.execute("PRAGMA table_info(profile_candidates)").fetchall()}
        if "request_hash" not in cand_cols:
            conn.execute("ALTER TABLE profile_candidates ADD COLUMN request_hash TEXT NOT NULL DEFAULT ''")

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

    def ping(self) -> None:
        with self._connect() as conn:
            conn.execute("SELECT 1").fetchone()

    def list_projects(self, owner: str) -> list[dict]:
        sql = """
            SELECT p.*, COUNT(d.id) AS drawing_count
            FROM profile_projects p
            LEFT JOIN profile_drawings d ON d.project_id = p.id AND d.owner = p.owner
            WHERE p.owner = ?
            GROUP BY p.id
            ORDER BY p.updated_at DESC
        """
        with self._connect() as conn:
            return [dict(r) for r in conn.execute(sql, (owner,)).fetchall()]

    def get_project(self, owner: str, project_id: str) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM profile_projects WHERE id = ? AND owner = ?",
                (project_id, owner),
            ).fetchone()
            return dict(row) if row else None

    def create_project(self, row: dict) -> dict:
        with self._connect() as conn:
            conn.execute(
                """INSERT INTO profile_projects (id, owner, name, description, tech_tag, created_at, updated_at)
                   VALUES (:id, :owner, :name, :description, :tech_tag, :created_at, :updated_at)""",
                row,
            )
        return {**row, "drawing_count": 0}

    def update_project(self, owner: str, project_id: str, name: str, description: str, tech_tag: str, updated_at: str) -> dict | None:
        with self._connect() as conn:
            cur = conn.execute(
                """UPDATE profile_projects SET name = ?, description = ?, tech_tag = ?, updated_at = ?
                   WHERE id = ? AND owner = ?""",
                (name, description, tech_tag, updated_at, project_id, owner),
            )
            if cur.rowcount == 0:
                return None
            row = conn.execute("SELECT * FROM profile_projects WHERE id = ? AND owner = ?", (project_id, owner)).fetchone()
            return dict(row) if row else None

    def delete_project(self, owner: str, project_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM profile_projects WHERE id = ? AND owner = ?", (project_id, owner))
            return cur.rowcount > 0

    def list_drawings(self, owner: str, project_id: str | None = None, query: str = "") -> list[dict]:
        clauses = ["d.owner = ?"]
        params: list[object] = [owner]
        if project_id:
            clauses.append("d.project_id = ?")
            params.append(project_id)
        if query:
            like = f"%{query.lower()}%"
            clauses.append("(LOWER(d.name) LIKE ? OR LOWER(p.name) LIKE ? OR LOWER(p.tech_tag) LIKE ?)")
            params.extend([like, like, like])
        sql = f"""
            SELECT d.id, d.project_id, p.name AS project_name, p.tech_tag, d.name,
                   d.current_rev_num, d.working_etag, d.thumbnail_svg,
                   d.node_count, d.artboard_count, d.created_at, d.updated_at
            FROM profile_drawings d
            JOIN profile_projects p ON p.id = d.project_id
            WHERE {' AND '.join(clauses)}
            ORDER BY d.updated_at DESC
        """
        with self._connect() as conn:
            return [dict(r) for r in conn.execute(sql, params).fetchall()]

    def get_drawing(self, owner: str, drawing_id: str) -> dict | None:
        sql = """
            SELECT d.*, p.name AS project_name, p.tech_tag
            FROM profile_drawings d
            JOIN profile_projects p ON p.id = d.project_id
            WHERE d.id = ? AND d.owner = ?
        """
        with self._connect() as conn:
            row = conn.execute(sql, (drawing_id, owner)).fetchone()
            return dict(row) if row else None

    def create_drawing_with_initial_rev(self, drawing: dict, revision: dict) -> dict:
        with self._connect(write=True) as conn:
            conn.execute(
                """INSERT INTO profile_drawings
                   (id, project_id, owner, name, current_rev_num, working_etag, working_json,
                    thumbnail_svg, node_count, artboard_count, created_at, updated_at)
                   VALUES (:id, :project_id, :owner, :name, :current_rev_num, :working_etag, :working_json,
                           :thumbnail_svg, :node_count, :artboard_count, :created_at, :updated_at)""",
                drawing,
            )
            conn.execute(
                """INSERT INTO profile_revisions
                   (id, drawing_id, owner, rev_num, note, snapshot_json, thumbnail_svg, request_id, request_hash, is_frozen, created_at)
                   VALUES (:id, :drawing_id, :owner, :rev_num, :note, :snapshot_json, :thumbnail_svg, :request_id, :request_hash, :is_frozen, :created_at)""",
                revision,
            )
            conn.execute("UPDATE profile_projects SET updated_at = ? WHERE id = ? AND owner = ?",
                         (drawing["updated_at"], drawing["project_id"], drawing["owner"]))
        return self.get_drawing(drawing["owner"], drawing["id"])  # type: ignore[return-value]

    def update_drawing_working(
        self, owner: str, drawing_id: str, expected_etag: str, fields: dict,
    ) -> tuple[bool, dict | None]:
        with self._connect(write=True) as conn:
            cur = conn.execute(
                """UPDATE profile_drawings
                   SET name = :name, working_etag = :working_etag, working_json = :working_json,
                       thumbnail_svg = :thumbnail_svg, node_count = :node_count,
                       artboard_count = :artboard_count, updated_at = :updated_at
                   WHERE id = :id AND owner = :owner AND working_etag = :expected_etag""",
                {**fields, "id": drawing_id, "owner": owner, "expected_etag": expected_etag},
            )
            row = conn.execute(
                """SELECT d.*, p.name AS project_name, p.tech_tag FROM profile_drawings d
                   JOIN profile_projects p ON p.id = d.project_id WHERE d.id = ? AND d.owner = ?""",
                (drawing_id, owner),
            ).fetchone()
            if cur.rowcount == 0:
                return False, dict(row) if row else None
            # Ordinary Ctrl+S updates the current mutable working revision (never mutating frozen snapshots).
            conn.execute(
                """UPDATE profile_revisions
                   SET snapshot_json = ?, thumbnail_svg = ?
                   WHERE drawing_id = ? AND owner = ? AND rev_num = ? AND is_frozen = 0""",
                (fields["working_json"], fields["thumbnail_svg"], drawing_id, owner, row["current_rev_num"]),
            )
            conn.execute("UPDATE profile_projects SET updated_at = ? WHERE id = ? AND owner = ?",
                         (fields["updated_at"], row["project_id"], owner))
            return True, dict(row)

    def freeze_current_revision(self, owner: str, drawing_id: str) -> None:
        with self._connect(write=True) as conn:
            row = conn.execute(
                "SELECT current_rev_num, working_json, thumbnail_svg FROM profile_drawings WHERE id = ? AND owner = ?",
                (drawing_id, owner),
            ).fetchone()
            if not row:
                return
            conn.execute(
                """UPDATE profile_revisions
                   SET snapshot_json = ?, thumbnail_svg = ?, is_frozen = 1
                   WHERE drawing_id = ? AND owner = ? AND rev_num = ? AND is_frozen = 0""",
                (row["working_json"], row["thumbnail_svg"], drawing_id, owner, row["current_rev_num"]),
            )

    def delete_drawing(self, owner: str, drawing_id: str) -> bool:
        with self._connect(write=True) as conn:
            cur = conn.execute("DELETE FROM profile_drawings WHERE id = ? AND owner = ?", (drawing_id, owner))
            return cur.rowcount > 0

    def list_revisions(self, owner: str, drawing_id: str) -> list[dict]:
        sql = """
            SELECT id, drawing_id, rev_num, note, thumbnail_svg, is_frozen, created_at
            FROM profile_revisions WHERE owner = ? AND drawing_id = ?
            ORDER BY rev_num DESC
        """
        with self._connect() as conn:
            return [dict(r) for r in conn.execute(sql, (owner, drawing_id)).fetchall()]

    def get_revision(self, owner: str, drawing_id: str, rev_num: int) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM profile_revisions WHERE owner = ? AND drawing_id = ? AND rev_num = ?",
                (owner, drawing_id, rev_num),
            ).fetchone()
            return dict(row) if row else None

    def find_revision_by_request(self, owner: str, drawing_id: str, request_id: str) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM profile_revisions WHERE owner = ? AND drawing_id = ? AND request_id = ?",
                (owner, drawing_id, request_id),
            ).fetchone()
            return dict(row) if row else None

    def commit_new_revision(self, owner: str, drawing_id: str, expected_etag: str, revision: dict, drawing_patch: dict) -> tuple[bool, dict | None]:
        with self._connect(write=True) as conn:
            existing = conn.execute(
                """SELECT d.*, p.name AS project_name, p.tech_tag FROM profile_drawings d
                   JOIN profile_projects p ON p.id = d.project_id WHERE d.id = ? AND d.owner = ?""",
                (drawing_id, owner),
            ).fetchone()
            if not existing:
                return False, None
            if existing["working_etag"] != expected_etag:
                return False, dict(existing)
            # Freeze the previous working revision with its last successfully saved content (never altering already-frozen rows).
            conn.execute(
                """UPDATE profile_revisions
                   SET snapshot_json = ?, thumbnail_svg = ?, is_frozen = 1
                   WHERE drawing_id = ? AND owner = ? AND rev_num = ? AND is_frozen = 0""",
                (existing["working_json"], existing["thumbnail_svg"], drawing_id, owner, existing["current_rev_num"]),
            )
            next_rev = int(existing["current_rev_num"]) + 1
            rev_row = {**revision, "rev_num": next_rev}
            conn.execute(
                """UPDATE profile_drawings
                   SET current_rev_num = :rev_num, working_etag = :working_etag, working_json = :working_json,
                       thumbnail_svg = :thumbnail_svg, node_count = :node_count,
                       artboard_count = :artboard_count, updated_at = :updated_at
                   WHERE id = :id AND owner = :owner AND working_etag = :expected_etag""",
                {**drawing_patch, "rev_num": next_rev, "id": drawing_id, "owner": owner, "expected_etag": expected_etag},
            )
            conn.execute(
                """INSERT INTO profile_revisions
                   (id, drawing_id, owner, rev_num, note, snapshot_json, thumbnail_svg, request_id, request_hash, is_frozen, created_at)
                   VALUES (:id, :drawing_id, :owner, :rev_num, :note, :snapshot_json, :thumbnail_svg, :request_id, :request_hash, :is_frozen, :created_at)""",
                rev_row,
            )
            conn.execute("UPDATE profile_projects SET updated_at = ? WHERE id = ? AND owner = ?",
                         (drawing_patch["updated_at"], existing["project_id"], owner))
            return True, rev_row

    def find_candidate_by_request(self, owner: str, drawing_id: str, request_id: str) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM profile_candidates WHERE owner = ? AND drawing_id = ? AND request_id = ?",
                (owner, drawing_id, request_id),
            ).fetchone()
            return dict(row) if row else None

    def flow_reference(self, owner: str, module_id: str, version: int) -> dict:
        with self._connect() as conn:
            row = conn.execute(MODULE_VERSIONS + " AND m.id = :id",
                               {"owner": owner, "version": version, "id": module_id}).fetchone()
            if not row:
                raise LookupError("module version unavailable")
            return {"type": "module.insert", "mode": "pinned", "moduleId": module_id,
                    "moduleName": row["name"], "versionNum": version, "x": 635, "y": 145,
                    "nodes": json.loads(row["nodes_json"]), "bindings": json.loads(row["bindings_json"])}

    def verify_candidate_modules(self, owner: str, commands: list[dict]) -> None:
        if any(cmd.get("type") == "module.insert" for cmd in commands):
            with self._connect() as conn:
                verify_modules(conn, owner, commands)

    def insert_candidate(self, cand: dict) -> dict:
        with self._connect(write=True) as conn:
            verify_modules(conn, cand["owner"], json.loads(cand["commands_json"]))
            conn.execute(
                """INSERT INTO profile_candidates
                   (id, drawing_id, owner, base_etag, request_id, request_hash, commands_json, candidate_json, summary_json, status, created_at)
                   VALUES (:id, :drawing_id, :owner, :base_etag, :request_id, :request_hash, :commands_json, :candidate_json, :summary_json, :status, :created_at)""",
                cand,
            )
        return cand

    def list_candidates(self, owner: str, drawing_id: str) -> list[dict]:
        with self._connect() as conn:
            rows = conn.execute(
                """SELECT id, drawing_id, base_etag, summary_json, status, created_at
                   FROM profile_candidates WHERE owner = ? AND drawing_id = ?
                   ORDER BY created_at DESC""",
                (owner, drawing_id),
            ).fetchall()
            return [dict(r) for r in rows]

    def get_candidate(self, owner: str, drawing_id: str, candidate_id: str) -> dict | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM profile_candidates WHERE owner = ? AND drawing_id = ? AND id = ?",
                (owner, drawing_id, candidate_id),
            ).fetchone()
            return dict(row) if row else None

    def apply_candidate_atomic(
        self, owner: str, drawing_id: str, candidate_id: str, expected_etag: str, fields: dict,
    ) -> tuple[str, dict | None]:
        """Atomically verify candidate pending + etag match, save working doc, and mark candidate applied."""
        with self._connect(write=True) as conn:
            cand = conn.execute(
                "SELECT * FROM profile_candidates WHERE owner = ? AND drawing_id = ? AND id = ?",
                (owner, drawing_id, candidate_id),
            ).fetchone()
            if not cand:
                return "not_found", None
            if cand["status"] != "pending":
                return "not_pending", None
            verify_modules(conn, owner, json.loads(cand["commands_json"]))
            existing = conn.execute(
                """SELECT d.*, p.name AS project_name, p.tech_tag FROM profile_drawings d
                   JOIN profile_projects p ON p.id = d.project_id WHERE d.id = ? AND d.owner = ?""",
                (drawing_id, owner),
            ).fetchone()
            if not existing:
                return "not_found", None
            if cand["base_etag"] != expected_etag or existing["working_etag"] != expected_etag:
                return "conflict", dict(existing)
            conn.execute(
                """UPDATE profile_drawings
                   SET name = :name, working_etag = :working_etag, working_json = :working_json,
                       thumbnail_svg = :thumbnail_svg, node_count = :node_count,
                       artboard_count = :artboard_count, updated_at = :updated_at
                   WHERE id = :id AND owner = :owner AND working_etag = :expected_etag""",
                {**fields, "id": drawing_id, "owner": owner, "expected_etag": expected_etag},
            )
            conn.execute(
                """UPDATE profile_revisions
                   SET snapshot_json = ?, thumbnail_svg = ?
                   WHERE drawing_id = ? AND owner = ? AND rev_num = ? AND is_frozen = 0""",
                (fields["working_json"], fields["thumbnail_svg"], drawing_id, owner, existing["current_rev_num"]),
            )
            conn.execute("UPDATE profile_candidates SET status = 'applied' WHERE id = ? AND owner = ?", (candidate_id, owner))
            conn.execute("UPDATE profile_projects SET updated_at = ? WHERE id = ? AND owner = ?",
                         (fields["updated_at"], existing["project_id"], owner))
            updated = conn.execute(
                """SELECT d.*, p.name AS project_name, p.tech_tag FROM profile_drawings d
                   JOIN profile_projects p ON p.id = d.project_id WHERE d.id = ? AND d.owner = ?""",
                (drawing_id, owner),
            ).fetchone()
            return "ok", dict(updated) if updated else None

    def discard_pending_candidate(self, owner: str, drawing_id: str, candidate_id: str) -> bool:
        with self._connect(write=True) as conn:
            cur = conn.execute(
                """UPDATE profile_candidates SET status = 'discarded'
                   WHERE id = ? AND owner = ? AND drawing_id = ? AND status = 'pending'""",
                (candidate_id, owner, drawing_id),
            )
            return cur.rowcount > 0
