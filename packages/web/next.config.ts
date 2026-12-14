import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  output: "export",
  transpilePackages: ["@git-conductor/core"],
}

export default nextConfig
