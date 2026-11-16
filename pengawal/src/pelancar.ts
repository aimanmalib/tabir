// The seam to the `siasat` triage agent. Each detected change is handed to a
// launcher; the default one queues it under the state folder for the agent to
// pick up, so a slow triage never holds up the hourly run.
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Perubahan } from "./sejarah.ts";

export interface PelancarSiasat {
  lancar(p: Perubahan): Promise<void>;
}

export class BarisanSiasat implements PelancarSiasat {
  private readonly fail: string;
  constructor(fail: string) {
    this.fail = fail;
  }
  async lancar(p: Perubahan): Promise<void> {
    mkdirSync(dirname(this.fail), { recursive: true, mode: 0o700 });
    appendFileSync(this.fail, JSON.stringify(p) + "\n", { mode: 0o600 });
  }
}
