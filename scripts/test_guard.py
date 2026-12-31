import tempfile
import unittest
from pathlib import Path

from guard import scan


class GuardTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.put("main.py", "")
        self.put("main.ts", "")

    def put(self, name, source):
        folder = "backend/app" if name.endswith(".py") else "frontend/src"
        path = self.root / folder / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text(source, encoding="utf8")

    def test_large_unicode_input(self):
        self.put("features/a/Page.ts", "//" + "資料" * 120000 + "\nfetch('/probe')")
        self.assertEqual([(i["rule"], i["line"]) for i in scan(self.root)], [("http", 2)])

    def test_scanner_io_failure(self):
        from unittest.mock import patch
        from subprocess import CompletedProcess
        with patch("guard.subprocess.run", return_value=CompletedProcess([], 1, "", "EAGAIN: read private")):
            finding, = scan(self.root)
        self.assertEqual(finding["severity"], "error")
        self.assertIn("EAGAIN", finding["reason"])
        self.assertNotIn("private", str(finding))
        self.assertNotIn("setup", finding["fix"])

    def test_normal(self):
        self.put("a/router.py", "from .service import run as repository")
        self.put("a/service.py", "from .repository import fetch as router")
        self.put("a/repository.py", "import sqlite3")
        self.put("features/a/api.ts", "export const send = window.fetch")
        self.put("features/a/Page.vue", """<script setup lang="ts">
import {send} from './api'
// fetch(); axios()
const label = 'fetch('
const cache = {fetch(){}}; cache.fetch()
function local(fetch: Function){fetch()}
</script><template><p>fetch()</p></template>
<style scoped>/* :global(body) */ p{content:":global(*)"}</style>""")
        self.put("shared/theme.css", ":root{--label:'fetch()'}")
        self.assertEqual(scan(self.root), [])

    def test_style_debt(self):
        self.put("features/a/Page.vue", """<template><main/></template><style scoped>
.feature-b .field{color:red}
#pane .a.b.c.d{margin:0}
.x{color:red!important}.x{color:blue}
body{padding:0}
</style>""")
        issues = scan(self.root)
        self.assertCountEqual([i["rule"] for i in issues if i["severity"] == "error"],
                              ["boundary", "boundary", "override"])
        self.assertCountEqual([i["rule"] for i in issues if i["severity"] == "warning"],
                              ["specificity", "cascade"])

    def test_custom_style(self):
        self.put("shared/theme.css", ':root[data-theme="new"]{--ink:#145}')
        self.put("shared/styles/index.css", '@layer tokens, base, themes, components;\n@import "./tokens.css";\n@import "./themes/plum.css";')
        self.put("shared/styles/tokens.css", '@layer tokens { :root { --ink: #111; } }')
        self.put("shared/styles/themes/plum.css", '@layer themes { :root[data-theme="plum"] { --ink: #312; } }')
        self.put("features/a/Page.vue", """<template><main/></template><style scoped>
.feature-a{display:grid}
@media(max-width:600px){.feature-a{display:block}}
/* vendor: date picker inline width issue 42 */
.vendor-picker :deep(.popup){width:100%!important}
</style>""")
        self.put("features/compare/Page.vue", """<template><section class="workspace"><div class="pane"/></section></template><style scoped>
.workspace{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.pane{overflow:auto;min-width:0}
@media(max-width:740px){.workspace{grid-template-columns:1fr}}
</style>""")
        self.assertEqual(scan(self.root), [])

    def test_layered_css_boundaries(self):
        self.put("shared/styles/index.css", '@import "https://cdn.invalid/font.css";\nbody{margin:0}')
        self.put("shared/styles/themes/plum.css", ':root[data-theme="plum"]{--ink:#111}\n.card{padding:8px}')
        self.put("features/a/extra.css", '.box{color:red}')
        rules = [i["rule"] for i in scan(self.root)]
        self.assertCountEqual(rules, ["global", "theme", "boundary", "theme"])

    def test_layers(self):
        self.put("a/routers/read.py", "from .. import repository as db")
        self.put("a/repository.py", "from .service import run")
        self.put("a/service.py", "from .helpers import f")
        self.put("a/helpers.py", "import fastapi as api")
        self.put("a/rules/check.py", "from sqlite3 import connect as open_db")
        self.put("a/write_service.py", "from app.a.router import x")
        self.assertEqual(len([i for i in scan(self.root) if i["rule"] == "layer"]), 5)

    def test_cycles(self):
        self.put("a/x.py", "from . import y")
        self.put("a/y.py", "from .x import f")
        self.put("features/a/Page.vue", "<script>import './sub'</script>")
        self.put("features/a/sub/index.ts", "export * from '@/features/a/Page.vue'")
        self.assertEqual([i["rule"] for i in scan(self.root)], ["cycle", "cycle"])

    def test_frontend_boundaries(self):
        self.put("features/a/api.ts", "export const send = fetch")
        self.put("shared/state.js", "export * from '../features/a/api'")
        self.put("util.ts", "const fetch = () => 1; fetch()")
        self.put("outside.js", "fetch('/')")
        self.put("a.vue", "<template><p/></template><style scoped>p{color:red!important}</style>")
        self.put("b.vue", "<template><p/></template><style scoped>@import 'other.css';</style>")
        self.put("c.ts", "import type {T} from './d'")
        self.put("d.ts", "import './c'; export type T = string")
        result = scan(self.root)
        self.assertCountEqual([i["rule"] for i in result], ["shared", "override", "http", "global"])
        self.assertEqual([i["file"] for i in result if i["rule"] == "http"], ["frontend/src/outside.js"])

    def test_missing_source(self):
        (self.root / "frontend/src/main.ts").unlink()
        self.assertEqual([i["rule"] for i in scan(self.root)], ["missing"])

    def test_http_and_styles(self):
        self.put("a.vue", """<script setup>
const send = window['fetch']
</script><template><button @click="fetch('/')"/></template>
<style data-scoped>p{}</style><style scoped>:global(body){color:red}</style>""")
        self.put("nested/send.js", "const {fetch:send}=globalThis")
        self.put("nested/request.ts", "import client from 'axios'")
        self.put("other.ts", "const send=fetch")
        self.put("other.css", "body{}")
        rules = [i["rule"] for i in scan(self.root)]
        self.assertCountEqual(rules, ["http"]*5 + ["scope", "global", "theme"])

    def test_limits_and_repair(self):
        self.put("main.py", "#\n"*150)
        self.put("shared/theme.css", "\n"*400)
        self.put("main.ts", "\n"*500)
        self.put("f.py", "async def f():\n" + "    pass\n"*99)
        self.assertFalse(any(i["severity"] == "error" for i in scan(self.root)))
        for path in self.root.rglob("*.*"):
            with path.open("a") as stream:
                stream.write("    pass\n" if path.name == "f.py" else "\n")
        self.assertCountEqual([i["rule"] for i in scan(self.root) if i["severity"] == "error"],
                              ["size"]*3 + ["function"])
        self.put("main.py", "")
        self.put("main.ts", "")
        self.put("shared/theme.css", "")
        self.put("f.py", "async def f():\n    pass")
        self.assertEqual(scan(self.root), [])

    def test_diagnostics(self):
        self.put("part1.py", "def foo():\n a=1;b=2;c=3;return a+b+c")
        self.put("b.py", "def bar():\n a=1;b=2;c=3;return a+b+c")
        self.put("bad.py", "def (")
        self.put("bad.js", "const x = ;")
        results = scan(self.root)
        self.assertCountEqual([i["rule"] for i in results], ["syntax","syntax","duplicate","split"])
        self.assertEqual(sum(i["severity"] == "error" for i in results), 2)
