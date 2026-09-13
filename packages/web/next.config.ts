import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  output: "export",
  transpilePackages: ["@git-bulk-maestro/core"],
}

export default nextConfig
