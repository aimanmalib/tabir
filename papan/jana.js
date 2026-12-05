#!/usr/bin/env node
// Build the dashboard pages. Runs the TypeScript sources directly (Node >= 22.18); no build step.
import { jalanProses } from "./src/jana.ts";

process.exitCode = await jalanProses(process.argv.slice(2), process.env);
