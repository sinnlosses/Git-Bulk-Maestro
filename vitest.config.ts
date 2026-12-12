import { configDefaults, defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    restoreMocks: true,
    exclude: [...configDefaults.exclude, "packages/e2e/**"],
  },
})
