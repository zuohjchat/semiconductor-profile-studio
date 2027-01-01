"""One visibility rule for the module index and version-pinned candidate imports."""
import json


MODULE_VERSIONS = """SELECT m.*, v.id AS version_id, v.ver_num, v.created_at AS version_date,
                   v.params_schema_json, v.defaults_json, v.nodes_json, v.bindings_json, v.note,
                   v.thumbnail_svg
                 FROM profile_modules m JOIN profile_module_versions v
                  ON m.id = v.module_id AND v.owner = m.owner AND v.ver_num = COALESCE(:version,m.latest_ver_num)
                 WHERE (m.owner = :owner OR m.scope = 'site') AND m.status = 'active'"""


def _same_value(left, right):
    # JSON numbers round-trip 1.0 as 1 in browsers, but true must never match 1.
    if isinstance(left, dict) and isinstance(right, dict):
        return left.keys() == right.keys() and all(_same_value(v, right[k]) for k, v in left.items())
    if isinstance(left, list) and isinstance(right, list):
        return len(left) == len(right) and all(_same_value(a, b) for a, b in zip(left, right))
    return isinstance(left, bool) == isinstance(right, bool) and left == right


def verify_modules(conn, owner: str, commands: list[dict]):
    """Use the caller's transaction, including the final optimistic write."""
    for cmd in commands:
        if cmd.get("type") != "module.insert":
            continue
        mid, version = cmd.get("moduleId"), cmd.get("versionNum")
        if (not isinstance(mid, str) or not mid or type(version) is not int or not 1 <= version <= 2**53 - 1
                or cmd.get("mode") not in ("pinned", "clone")):
            raise LookupError("invalid module reference")
        row = conn.execute(MODULE_VERSIONS + " AND m.id = :id",
                           {"owner": owner, "version": version, "id": mid}).fetchone()
        if (not row or row["name"] != cmd.get("moduleName")
                or not _same_value(json.loads(row["nodes_json"]), cmd.get("nodes"))
                or not _same_value(json.loads(row["bindings_json"]), cmd.get("bindings", []))):
            raise LookupError("module version unavailable")
