# Installing the tabir skill in one project

`SKILL.md` teaches a coding agent to read Cloudflare through `tabir`. Install
it in the project that needs Cloudflare data, not for every session on the
machine: the agent then reads zones as the `interaktif` agent, and each read
lands in the Terminal 3 log under that agent's identity.

1. Copy the skill into the project:

   ```sh
   mkdir -p <project>/.claude/skills
   cp -r kemahiran/tabir <project>/.claude/skills/tabir
   ```

2. Let the session run the read commands, and nothing else of `tabir`, in
   `<project>/.claude/settings.json`:

   ```json
   {
     "permissions": {
       "allow": ["Bash(tabir cf zon *)", "Bash(tabir cf dns *)", "Bash(tabir cf tetapan *)"],
       "deny": ["Bash(tabir cf purge *)"]
     }
   }
   ```

3. Start the session with the agent pinned, and `tabir` on `PATH`:

   ```sh
   TABIR_AGEN=interaktif TABIR_AGEN_KUNCI=interaktif claude
   ```

   `TABIR_AGEN_KUNCI` stops the session from borrowing another agent's key
   with `--agen`. Claude Code ignores a project's `permissions.allow` until
   the folder is trusted: open it interactively once and accept the prompt.
   A one-off run with `claude -p` can pass `--settings .claude/settings.json`
   instead.

4. Check what it did: `tabir log --jam 1` lists each call with its
   `seq_no`, agent and outcome.

The `interaktif` agent's grant covers `cf-baca` only. Purge stays with the
`deploy` agent, and only for accounts with a sealed purge token.
