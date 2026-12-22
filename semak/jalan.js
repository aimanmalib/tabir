#!/usr/bin/env node
// Entry of the public domain check. Runs the TypeScript sources directly
// (Node >= 22.18 type stripping); no build step.
import { jalanServis } from "./src/jalan.ts";

await jalanServis(process.env);
