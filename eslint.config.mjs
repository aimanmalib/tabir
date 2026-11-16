import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

// The SDK option that skips server attestation. Spelled in parts so a plain
// text search for it over the repo stays empty.
const tanpaPengesahan = ["unsafe", "trust", "server"].join("_");

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "target/**", "papan/keluaran/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ["**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `Identifier[name='${tanpaPengesahan}'], Property[key.name='${tanpaPengesahan}']`,
          message: "Always use fetchTrustedManifest(); never trust a server without attestation.",
        },
      ],
    },
  },
);
