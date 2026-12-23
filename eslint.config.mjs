import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const message = "Put interface text in messages/en.json.";
const attribute =
  "JSXAttribute[name.name=/^(alt|title|label|hint|placeholder|text|aria-(label|description|placeholder|roledescription|valuetext))$/]";
const literalText = [`:matches(JSXElement, JSXFragment) > JSXExpressionContainer`, `${attribute} > JSXExpressionContainer`, attribute]
  .flatMap((place) => [place, `${place} > :matches(ConditionalExpression, LogicalExpression)`])
  .flatMap((place) => [`${place} > Literal[value=/\\p{L}/u]`, `${place} > TemplateLiteral > TemplateElement[value.raw=/\\p{L}/u]`])
  .map((selector) => ({ selector, message }));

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
  {
    // Interface text belongs in messages/en.json.
    files: ["**/*.tsx"],
    ignores: [
      "**/*.test.tsx",
      // Old screens and their parts. Remove each entry with its rewrite, as below.
      "app/{admin,explore,itineraries,profile}/**",
      "app/trips/\\[id\\]/**",
      "components/{ActivityCard,BudgetChart,DestinationCard,Globe3D,TripMap}.tsx",
    ],
    rules: {
      "react/jsx-no-literals": [
        "error",
        {
          // Text between tags, also inside `{…}`, except marks that are the same in every language.
          noStrings: true,
          ignoreProps: true,
          allowedStrings: ["·", "–", "→", ".", ","],
        },
      ],
      // The same for either side of a condition, and for attributes that people see or hear.
      "no-restricted-syntax": ["error", ...literalText],
    },
  },
  // Old files with lint errors that are due to be replaced or deleted, so not
  // worth fixing. Listed one by one (brackets escaped) so that new files are
  // always linted. Remove each entry with its file; the list ends with Task 12.
  globalIgnores([
    // Rewritten by Task 9
    "app/profile/page.tsx",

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
    "lib/db/mongoose.ts",
    "lib/services/tripService.ts",
    "lib/store.ts",
  ]),
]);

export default eslintConfig;
