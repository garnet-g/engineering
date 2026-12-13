import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  { ignores: [".next/**", ".next-e2e/**", "test-results/**", "playwright-report/**", "node_modules/**", "next-env.d.ts", "scripts/__fixtures__/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    // Pages, layouts, actions and components reach data only through getServices().
    files: ["src/app/**/*.{ts,tsx}", "src/features/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}", "src/middleware.ts"],
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: ["@/mock", "@/mock/*", "@/http", "@/http/*", "**/mock", "**/mock/*", "**/http", "**/http/*"], message: "Use getServices() from @/services instead." }] }],
    },
  },
  {
    // Contracts are framework-free.
    files: ["src/contracts/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["next", "next/*", "react", "react/*", "react-dom", "react-dom/*"] }],
    },
  },
];

export default config;
