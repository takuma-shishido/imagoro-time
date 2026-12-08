import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";
import { determinismConfigs } from "./eslint.determinism.mjs";

/** lint しない場所。eslint.determinism.test.mjs も同じものを使う。 */
export const ignores = ["**/node_modules/**", ".build/**", "apps/desktop/macos/**", "**/*.d.ts"];

export default tseslint.config(
  { ignores },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    // 依存の抜けは誤り（docs/DETERMINISM.md）。外すコメントは determinism/no-disable-directive が止める。
    rules: { ...reactHooks.configs.recommended.rules, "react-hooks/exhaustive-deps": "error" },
  },
  {
    // 設定ファイルは Node の CommonJS。
    files: ["**/*.config.js"],
    languageOptions: { sourceType: "commonjs", globals: globals.node },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  // 決定論の規則（docs/DETERMINISM.md）。許可した場所と例外のリストは eslint.determinism.mjs。
  ...determinismConfigs(),
);
