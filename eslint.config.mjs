import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const featureNames = [
  "problem-import",
  "tutor-settings",
  "learning-center",
  "solving-workspace",
  "phone-upload",
];

const featureInternals = featureNames.flatMap((feature) => [
  `@/features/${feature}/domain`,
  `@/features/${feature}/domain/**`,
  `@/features/${feature}/application`,
  `@/features/${feature}/application/**`,
  `@/features/${feature}/infrastructure`,
  `@/features/${feature}/infrastructure/**`,
  `@/features/${feature}/ui`,
  `@/features/${feature}/ui/**`,
]);

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: featureInternals,
              message:
                "Import another feature through its public index.ts or server.ts, or through @/features/shared/domain.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/features/**/domain/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "react",
              message: "Domain modules must stay free of React.",
            },
            {
              name: "react-dom",
              message: "Domain modules must stay free of React DOM.",
            },
          ],
          patterns: [
            {
              group: ["next", "next/*"],
              message: "Domain modules must stay free of Next.js.",
            },
            {
              group: [
                "**/infrastructure/**",
                "**/ui/**",
                "**/application/**",
                ...featureInternals,
              ],
              message:
                "Domain modules cannot import infrastructure, UI, application, or another feature's internals.",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[object.name='process'][property.name='env']",
          message: "Domain modules must not read process.env.",
        },
      ],
    },
  },
  {
    files: ["src/features/**/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "**/infrastructure/**",
                "**/server",
                "**/server.ts",
                "@/features/*/server",
                ...featureInternals,
              ],
              message:
                "UI modules cannot import infrastructure, server providers, or another feature's internals.",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[object.name='process'][property.name='env']",
          message: "UI modules must not read process.env.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "reports/**",
    ".stryker-tmp/**",
    ".features-gen/**",
  ]),
]);

export default eslintConfig;
