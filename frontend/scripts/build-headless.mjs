import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const frontendDir = path.resolve(__dirname, '..')
const repoRoot = path.resolve(frontendDir, '..')
const require = createRequire(import.meta.url)
const esbuild = require(path.join(frontendDir, 'node_modules', 'esbuild'))

const entry = path.join(frontendDir, 'src/features/profile/headless/cli.ts')
const outfile = path.join(repoRoot, 'backend/app/profile/core/profile-core-cli.mjs')

const check = process.argv.includes('--check')
const result = esbuild.buildSync({
  absWorkingDir: frontendDir,
  write: !check,
  entryPoints: [entry],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  outfile,
  nodePaths: [path.join(frontendDir, 'node_modules')],
})

if (check) {
  const normalize = text => text.replaceAll('\r\n', '\n')
  if (normalize(readFileSync(outfile, 'utf8')) !== normalize(result.outputFiles[0].text)) {
    console.error('Stale headless CLI. Run node frontend/scripts/build-headless.mjs')
    process.exit(1)
  }
} else console.log(`Built headless core CLI -> ${path.relative(repoRoot, outfile)}`)
