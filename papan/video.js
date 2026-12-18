#!/usr/bin/env node
// Scene data for the demo film from data.json and `tabir log --json`. Runs the TypeScript sources directly (Node >= 22.18).
import { jalanVideo } from "./src/video.ts";

process.exitCode = jalanVideo(process.argv.slice(2), process.env);
