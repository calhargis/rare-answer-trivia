import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Route handlers read game content from disk at request time; ship it with them.
  outputFileTracingIncludes: {
    "/api/**/*": ["./games/**/*.json"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
