#!/usr/bin/env node
// Cron entry for the posture watcher. Runs the TypeScript sources directly
// (Node >= 22.18 type stripping); no build step.
import { jalanProses } from "./src/jalan.ts";

process.exitCode = await jalanProses(process.env);
