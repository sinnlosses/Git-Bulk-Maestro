import { chmod, mkdir, writeFile } from "node:fs/promises"
import { build } from "esbuild"

const OUTFILE = "dist/gcon.mjs"
const SOURCE_SHEBANG = "#!/usr/bin/env tsx\n"
const NODE_SHEBANG = "#!/usr/bin/env node\n"

// 入口の shebang は開発用の `tsx` なので、生成物では `node` に差し替える。
// 依存の CommonJS が `require` を呼ぶため、ESM の束ねには `require` を足す。
const result = await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
  outfile: OUTFILE,
  banner: {
    js: "import { createRequire as __gconCreateRequire } from 'node:module'; const require = __gconCreateRequire(import.meta.url);",
  },
})

const [output] = result.outputFiles
if (output === undefined) throw new Error("esbuild の出力がありません")
const bundled = output.text.startsWith(SOURCE_SHEBANG)
  ? output.text.slice(SOURCE_SHEBANG.length)
  : output.text

await mkdir("dist", { recursive: true })
await writeFile(OUTFILE, NODE_SHEBANG + bundled)
await chmod(OUTFILE, 0o755)
