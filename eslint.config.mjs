import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// The features each feature may import. See docs/adr/0001-feature-structure.md.
const FEATURE_IMPORTS = {
  auth: [],
  // The preview of the new workspace. It goes once the app has moved to it.
  design: ["canvas", "diagram"],
  diagram: [],
  projects: ["auth"],
  run: ["diagram"],
  canvas: ["run", "diagram"],
  share: ["canvas", "run", "diagram"],
  workspace: ["canvas", "run", "diagram", "projects", "auth"],
};

const restrict = (files, ...patterns) => ({
  files,
  rules: { "no-restricted-imports": ["error", { patterns }] },
});

// Matches both `@/folder/...` and relative paths that climb to the folder.
const folders = (names, message) => ({
  regex: `^(@/|(\\.\\./)+)(${names.join("|")})(/|$)`,
  message,
});

const featureRules = Object.entries(FEATURE_IMPORTS).map(([name, allowed]) => {
  const blocked = Object.keys(FEATURE_IMPORTS).filter(
    (other) => other !== name && !allowed.includes(other),
  );
  return restrict(
    [`src/features/${name}/**`],
    folders(["app"], "Routes import features, never the other way round."),
    {
      regex: `^(@/features/|(\\.\\./)+(features/)?)(${blocked.join("|")})(/|$)`,
      message: `The ${name} feature may not import this feature.`,
    },
  );
});

const LIB_RULE = folders(
  ["app", "features", "components", "server"],
  "src/lib holds pure code and imports only from src/lib.",
);

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // eslint-plugin-react 7 crashes detecting the version under ESLint 10.
    settings: { react: { version: "19.3" } },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { ignoreRestSiblings: true },
      ],
    },
  },
  ...featureRules,
  restrict(
    ["src/components/**"],
    folders(["app", "features", "server"], "Shared UI may not use features."),
  ),
  restrict(
    ["src/server/**"],
    folders(["app", "features", "components"], "The server may not use UI."),
  ),
  restrict(["src/lib/**"], LIB_RULE),
  restrict(["src/lib/simulation/**"], LIB_RULE, {
    regex: "^(react|react-dom|next|zustand|@xyflow/react)(/|$)",
    message: "The engine stays pure: no React, no I/O.",
  }),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Skills installed by other tools:
    ".agents/**",
  ]),
]);

export default eslintConfig;
