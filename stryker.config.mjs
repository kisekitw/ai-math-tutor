/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
const config = {
  testRunner: "vitest",
  reporters: ["clear-text", "progress", "json"],
  ignoreStatic: true,
  mutate: ["src/features/**/domain/**/*.ts", "!src/features/**/domain/**/*.test.ts"],
  thresholds: {
    high: 90,
    low: 80,
    break: 80,
  },
};

export default config;
