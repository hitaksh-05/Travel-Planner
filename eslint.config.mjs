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
    ignores: ["**/*.test.tsx"],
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
]);

export default eslintConfig;
