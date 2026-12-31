"""Resolve local imports before checking architectural dependencies."""
import ast
import importlib.util
from pathlib import Path

LAYERS = {
    "router": {"repository", "db"},
    "service": {"router", "web", "db"},
    "repository": {"router", "service", "web"},
    "rule": {"router", "service", "repository", "web", "db"},
}
EXTERNAL = {"web": {"fastapi", "starlette"}, "db": {"sqlite3", "sqlalchemy", "psycopg", "oracledb"}}


def layer(module):
    for part in reversed(module.split(".")[1:]):
        for token in part.lower().split("_"):
            for role in LAYERS:
                if token in (role, role + "s") or (role == "repository" and token == "repositories"):
                    return role


def imports(node, package, modules):
    if isinstance(node, ast.Import):
        return [alias.name for alias in node.names]
    base = importlib.util.resolve_name("." * node.level + (node.module or ""), package)
    result = []
    for alias in node.names:
        target = base + "." + alias.name
        if target in modules or (not node.module and base not in modules):
            result.append(target)
        elif base not in result:
            result.append(base)
    return result


def inspect_python(files, issue, edge, duplicate):
    modules = {}
    for file in files:
        path = Path(file).relative_to("backend").with_suffix("")
        if path.name == "__init__":
            path = path.parent
        modules[".".join(path.parts)] = file
    dependencies = {}
    for module, file in modules.items():
        package = module if file.endswith("/__init__.py") else module.rpartition(".")[0]
        dependencies[module] = []
        try:
            tree = ast.parse(files[file])
        except SyntaxError as exc:
            issue(file, exc.lineno, "syntax", "Python 無法解析", "修正語法後重新檢查")
            continue
        for node in ast.walk(tree):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                size = node.end_lineno - node.lineno + 1
                if size >= 60:
                    issue(file, node.lineno, "function", f"{node.name} 有 {size} 行，上限 100",
                          "分離查詢、驗證或寫入", "error" if size > 100 else "warning")
                if len(node.body) >= 4:
                    duplicate(file, node.lineno, tuple(ast.dump(s) for s in node.body))
            if not isinstance(node, (ast.Import, ast.ImportFrom)):
                continue
            try:
                targets = imports(node, package, modules)
            except ImportError:
                issue(file, node.lineno, "import", "相對引用超出套件", "核對 app 下的套件位置")
                continue
            for target in targets:
                target = target.removeprefix("backend.")
                dependencies[module].append((target, node.lineno))
                if target in modules and target != module:
                    edge(file, modules[target], node.lineno)
    for module, refs in dependencies.items():
        role = layer(module)
        if not role:
            continue
        for target, line in refs:
            check_path(module, role, target, line, dependencies, modules, issue)


def check_path(source, role, target, line, dependencies, modules, issue):
    # A legitimate layer owns its dependencies. Follow unclassified helpers only.
    seen = {source}
    pending = [(target, [target])]
    while pending:
        name, chain = pending.pop()
        if name in seen:
            continue
        seen.add(name)
        package = name.split(".")[0]
        destination = layer(name) if package == "app" else next(
            (kind for kind, names in EXTERNAL.items() if package in names), None)
        if destination in LAYERS[role]:
            issue(modules[source], line, "layer", f"{role} 不可依賴 " + " → ".join(chain),
                  "HTTP 放 router，業務放 service，資料存取放 repository，純規則只接收值")
        elif not destination:
            pending.extend((child, chain + [child]) for child, _ in dependencies.get(name, []))
