# 0034. A missing record comes with one safe step

- Status: accepted
- Date: 2026-12-23

## Context

The check said "No `DMARC` record" and stopped there. Someone who owns a domain
but does not run DNS could not do anything with that. Advice has a risk of its
own: `p=reject`, or an SPF record that lists nobody, can stop the real mail of
a domain that uses email.

## Decision

- Each missing SPF, `DMARC` or CAA record gets one step under its row. A record
  that is there, broken or could not be read gets none.
- The strict records, `v=spf1 -all` and `p=reject`, are shown only when the
  domain lists no mail server or says it takes no mail. If the mail servers
  could not be read, the domain counts as one that takes mail.
- A domain can send mail without a mail server of its own. So `p=reject` also
  needs an SPF record that is missing or ends in `-all`.
- A domain with mail gets `p=none`, which blocks nothing, and the SPF lines of
  the providers in `semak.spf_pembekal`.
- CAA is marked optional and has no line to copy: a wrong name there stops the
  next certificate.
- "Check again" sends the same name as a new check, within the same limits.
- The example under the form comes from `semak.contoh_jawapan`, with the day it
  was read. The page's own script explains it when the page is built.

## Consequences

- The steps are only on the check page. The page of a watch and the MCP answer
  report what is there and give no advice.
- A domain that sends mail with no mail server and no SPF record is still shown
  `p=reject`. The SPF step above it asks first whether the domain sends email.
- The example goes stale if example.com changes. Its date is on the page.

## Rollback

`git revert`, then build the pages.
