#!/usr/bin/env node
// Runs the TypeScript sources directly (Node 22 type stripping); no build step.
import { jalan } from "../src/main.ts";

const kod = await jalan(process.argv.slice(2), process.env, {
  tulis: (teks) => process.stdout.write(teks + "\n"),
  tulisRalat: (teks) => process.stderr.write(teks + "\n"),
});
process.exitCode = kod;
