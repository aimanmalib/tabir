# 0030. The two waits of a visitor show something

- Status: accepted
- Date: 2026-12-23

## Context

A check that cannot start soon is refused with the number of seconds to wait
(ADR-0029). The page dropped that number and showed an error, so the visitor
had to guess when to press again.

After pressing Watch, the visitor landed on a page with a name and a sentence.
The agent's first answer takes minutes, and up to half an hour beside a
watcher run, although the same visitor had read an answer seconds before.

## Decision

- Told to wait at most `semak.ulang.maks_s` seconds, the check page counts
  down and sends the same name again by itself, `semak.ulang.kali` times.
  After that it shows the service's own sentence. Cancel, or typing in the
  field, drops it. A longer wait, such as the hourly limit, is only said.
- The answer a watch was asked from goes to the watch page through the tab's
  `sessionStorage`. It is drawn there only for the same domain, with the time
  of the check and a sentence saying where it is from. It is removed when the
  agent's first answer arrives, on Stop, and when the link has ended.

## Consequences

- Trying again adds no call to Terminal 3 until a check really starts, because
  a refused check makes none. It can take two extra requests to the service.
- The domain and its answer are now kept in the browser, for that tab only.
  `localStorage` still holds the page key and nothing else, and the server
  stores nothing new.

## Rollback

Set `semak.ulang.kali` to 0 and build the pages for the first part; revert the
commit for the second.
