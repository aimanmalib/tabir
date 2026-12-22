#!/usr/bin/env node
// Print the test header value for one check of one domain, valid for a few minutes: node semak/tanda.js example.com
import { readFileSync } from "node:fs";
import { muat } from "../cli/src/konfig.ts";
import { namaDomain } from "./src/nama.ts";
import { tandaUjian } from "./src/ujian.ts";

const nama = namaDomain(process.argv[2]);
if (nama === null) {
  process.stderr.write("usage: node semak/tanda.js <domain>\n");
  process.exit(2);
}
const { semak } = muat(process.env);
const token = readFileSync(semak.token_fail, "utf8").trim();
process.stdout.write(tandaUjian(token, nama, Date.now() + semak.servis.ujian_ms) + "\n");
