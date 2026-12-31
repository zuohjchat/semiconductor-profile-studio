import fs from 'node:fs'
import path from 'node:path/posix'
import { createHash } from 'node:crypto'
import ts from 'typescript'
import { parse, compileTemplate } from '@vue/compiler-sfc'
import postcss from 'postcss'

const files = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const issues = [], edges = [], bodies = []
const root = 'frontend/src/'
const scripts = new Map()
function report(file, line, rule, reason, fix, severity = 'error') {
  issues.push({file, line, rule, reason, fix, severity})
}

function dependency(file, spec, line, api) {
  if (/^(axios|ky|ofetch|node-fetch|cross-fetch|undici)(\/|$)/.test(spec) && !api)
    http(file, line)
  const base = spec.startsWith('.') ? path.join(path.dirname(file), spec)
    : spec.replace(/^(@\/|~\/|\/src\/|src\/)/, root)
  for (const prefix of [base, base.replace(/\.js$/, '.ts'), base + '/index']) {
    for (const ext of ['', '.ts', '.js', '.vue', '.tsx', '.jsx', '.mjs', '.cjs', '.mts', '.cts']) {
      const target = prefix + ext
      if (Object.hasOwn(files, target)) {
        edges.push([file, target, line])
        if (file.startsWith(root+'shared/') && target.startsWith(root+'features/'))
          report(file, line, 'shared', '共用模組反向依賴功能', '從呼叫端傳入資料或回呼')
        return
      }
    }
  }
}

const STYLE_ROOT = root + 'shared/styles/'
const STYLE_LAYERS = new Set(['tokens.css', 'base.css', 'layout.css', 'components.css'])
const THEME_FILE = /^frontend\/src\/shared\/styles\/themes\/[a-z][a-z0-9-]*\.css$/

function allowedCss(file) {
  if (file === root + 'shared/theme.css' || file === STYLE_ROOT + 'index.css') return true
  if (file.startsWith(STYLE_ROOT) && STYLE_LAYERS.has(file.slice(STYLE_ROOT.length))) return true
  return THEME_FILE.test(file)
}

function css(file, source, start) {
  try {
    const tree = postcss.parse(source, {from: file})
    const declarations = new Map()
    const owner = file.match(/\/features\/([^/]+)\//)?.[1]
    const isIndex = file === STYLE_ROOT + 'index.css'
    const isTheme = THEME_FILE.test(file)
    tree.walk(node => {
      const line = start + node.source.start.line - 1
      if (node.type === 'atrule' && node.name === 'import') {
        const target = node.params.replace(/^['"]|['"]$/g, '').trim()
        const local = isIndex && /^\.\/(?:themes\/)?[a-z][a-z0-9-]*\.css$/.test(target)
        if (!local)
          report(file, line, 'global', '樣式會跨出元件或另載外部樣式表', '僅允許 shared/styles/index.css 匯入同目錄本機樣式檔，禁止外部資源')
      }
      if (node.type === 'rule' && /:{1,2}(global|v-global)\s*\(/.test(node.selector.replace(/"[^"]*"|'[^']*'/g,'')))
        report(file, line, 'global', '樣式會跨出元件或另載樣式表', '移除全域選擇器，共用樣式統一由 shared/styles/ 管理')
      const rule = node.type === 'rule' ? node : node.parent
      if (rule?.type !== 'rule') return
      const selector = rule.selector
      const vendor = file.endsWith('.vue') && /^\.vendor-[\w-]+ :deep\(\.[\w-]+\)$/.test(selector)
        && /^vendor:\s+\S.{7,}/.test(rule.prev()?.text ?? '')
      if (node.type === 'rule') {
        if (isIndex)
          report(file, line, 'theme', '樣式入口檔不應直接撰寫選擇器規則', '移至 tokens.css、base.css、components.css 或 themes/<名稱>.css')
        const inKeyframes = rule.parent?.type === 'atrule' && rule.parent.name === 'keyframes'
        for (const part of rule.selectors) {
          if (isTheme && !inKeyframes && !/^:root(?:\[data-theme=["'][a-z][a-z0-9-]*["']\])?$/.test(part.trim()))
            report(file, line, 'boundary', '主題檔只應定義 :root 與 data-theme 變數', '將版型或元件樣式移至 shared/styles/components.css 或元件 scoped')
          const foreign = [...part.matchAll(/\.feature-([\w-]+)/g)]
            .some(([,name]) => name !== owner)
          if (foreign || />>>|\/deep\/|::v-deep/.test(part)
              || (file.endsWith('.vue') && /^(?:body|html|:root)(?:\b|$)/.test(part)))
            report(file,line,'boundary','選擇器跨越樣式責任','只選取本元件節點')
          if (/#[-\w]+/.test(part.replace(/\[[^\]]*\]/g,'')) || (part.match(/\.[\w-]+/g) || []).length >= 4)
            report(file,line,'specificity','選擇器權重偏高','考慮元件局部類別','warning')
        }
        if (selector.includes(':deep(') && !vendor)
          report(file,line,'override','深入子元件可能影響其他功能','優先使用元件介面','warning')
      }
      if (node.type !== 'decl') return
      if (node.important && !vendor)
        report(file,line,'override','強制覆寫會阻礙客製','改用語意變數，第三方修正限具名範圍與原因')
      const context = []
      for (let p=rule.parent; p && p.type!=='root'; p=p.parent)
        context.push(p.selector || [p.name,p.params])
      const key = JSON.stringify([context,selector.trim(),node.prop])
      const first = declarations.get(key)
      if (first && first.rule !== rule)
        report(file,line,'cascade','同一條件已在第 '+first.line+' 行設定','確認是否能合併至來源','warning')
      else declarations.set(key,{rule,line})
    })
  } catch (error) {
    report(file, start + (error.line || 1) - 1, 'css', 'CSS 解析失敗', '檢查括號及屬性語法')
  }
}

function addScript(file, content, start, template = false) {
  const id = '/virtual/' + scripts.size + (/\.[jt]sx$/.test(file) ? '.tsx' : '.ts')
  const tree = ts.createSourceFile(id, content, {languageVersion:ts.ScriptTarget.Latest,
    setExternalModuleIndicator: source => { source.externalModuleIndicator = true }}, true)
  scripts.set(id, {file, tree, start, template})
}

for (const [file, source] of Object.entries(files)) {
  if (file.endsWith('.css')) {
    if (!allowedCss(file))
      report(file, 1, 'theme', '獨立 CSS 會影響其他功能', '移入元件 scoped 樣式或 shared/styles/ 分層目錄')
    css(file, source, 1)
  } else if (file.endsWith('.vue')) {
    const {descriptor, errors} = parse(source, {filename:file})
    for (const error of errors)
      report(file, error.loc?.start.line || 1, 'vue', 'Vue 區塊解析失敗', '檢查標籤和屬性')
    for (const block of descriptor.styles) {
      if (!block.scoped || block.src)
        report(file, block.loc.start.line, 'scope', '元件樣式未隔離或引用外部檔', '使用內嵌 <style scoped>')
      css(file, block.content, block.loc.start.line)
    }
    for (const block of [descriptor.script, descriptor.scriptSetup]) {
      if (!block) continue
      if (block.src) dependency(file, block.src, block.loc.start.line, false)
      addScript(file, block.content, block.loc.start.line)
    }
    const view = descriptor.template
    if (view) {
      const {code, errors} = compileTemplate({source:view.content, filename:file, id:'guard'})
      if (errors.length) report(file, view.loc.start.line, 'template', '模板無法編譯', '檢查模板表達式')
      else addScript(file, code, view.loc.start.line, true)
    }
  } else addScript(file, source, 1)
}

// Bind local names without loading libraries or executing project code.
const options = {noLib:true, noResolve:true, moduleDetection:ts.ModuleDetectionKind.Force}
const program = ts.createProgram([...scripts.keys()], options, {
  ...ts.createCompilerHost(options), getSourceFile: id => scripts.get(id)?.tree
})
const checker = program.getTypeChecker()
const network = new Set(['fetch','XMLHttpRequest','axios'])
const globals = new Set(['window','globalThis','self','_ctx'])
function http(file, line) {
  report(file, line, 'http', '畫面或一般模組直接存取 HTTP', '在該功能 api.ts 定義請求，互動層呼叫它')
}

function usesHttp(n) {
  if (ts.isIdentifier(n) && network.has(n.text)) {
    const p = n.parent
    if (ts.isPropertyAccessExpression(p) && p.name === n)
      return globals.has(p.expression.getText())
    if (ts.isBindingElement(p)) return (p.propertyName ?? p.name) === n
      && globals.has(p.parent.parent.initializer?.getText())
    if (ts.isShorthandPropertyAssignment(p)) return !checker.getShorthandAssignmentValueSymbol(p)
    return p.name !== n && !ts.isTypeNode(p) && !checker.getSymbolAtLocation(n)?.declarations
  }
  return ts.isElementAccessExpression(n) && globals.has(n.expression.getText())
    && network.has(n.argumentExpression?.text)
}

function inspect({file, tree, start, template}) {
  const api = /^frontend\/src\/features\/.+\/api\.ts$/.test(file)
  const lineAt = pos => template ? start : start + tree.getLineAndCharacterOfPosition(pos).line
  for (const diagnostic of program.getSyntacticDiagnostics(tree))
    report(file, lineAt(diagnostic.start), 'syntax', '腳本語法錯誤', '檢查 TypeScript 或 JavaScript 語法')
  function visit(n) {
    const line = lineAt(n.getStart())
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
      if (n.moduleSpecifier && !n.importClause?.isTypeOnly && !n.isTypeOnly)
        dependency(file, n.moduleSpecifier.text, line, api)
    }
    if (ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword ||
        n.expression.getText() === 'require') && ts.isStringLiteralLike(n.arguments[0] ?? n))
      dependency(file, n.arguments[0].text, line, api)
    if (!api && usesHttp(n)) http(file, line)
    if (!template && ts.isFunctionLike(n) && n.body) {
      const size = lineAt(n.end) - line + 1
      if (size >= 60) report(file, line, 'function', '函式有 '+size+' 行', '分離互動、請求和資料轉換', 'warning')
      if (n.body.statements?.length >= 4) {
        const code = ts.createPrinter({removeComments:true}).printNode(ts.EmitHint.Unspecified,n.body,tree)
        bodies.push([file, line, createHash('sha256').update(code).digest('hex')])
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(tree)
}
for (const script of scripts.values()) inspect(script)
console.log(JSON.stringify({issues, edges, bodies}))
