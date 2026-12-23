import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // Old files with lint errors that are due to be replaced or deleted, so not
  // worth fixing. Listed one by one (brackets escaped) so that new files are
  // always linted. Remove each entry with its file; the list ends with Task 12.
  globalIgnores([
    // Rewritten by Task 8 (moves to app/shared/[key])
    "app/share/\\[id\\]/page.tsx",

    // Rewritten by Task 9
    "app/page.tsx",
    "app/profile/page.tsx",
    "app/terms/page.tsx",

    // Rewritten by Task 10
    "app/trips/\\[id\\]/page.tsx",

    // Rewritten by Task 11
    "components/BudgetChart.tsx",
    "components/TripMap.tsx",

    // Deleted by Task 12
    "app/api/activities/route.ts",
    "app/api/cities/route.ts",
    "app/api/trips/route.ts",
    "app/api/trips/\\[id\\]/route.ts",
    "app/api/trips/\\[id\\]/copy/route.ts",
    "components/Globe3D.tsx", // imported nowhere
    "lib/apiClient.ts",
    "lib/context/AuthContext.tsx",
    "lib/db/mongoose.ts",
    "lib/services/tripService.ts",
    "lib/store.ts",
  ]),
]);

export default eslintConfig;
