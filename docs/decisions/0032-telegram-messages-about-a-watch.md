# 0032. Telegram messages about a watch

- Status: accepted
- Date: 2026-12-23

## Context

A watch shows what changed only to someone who opens its page, so its owner
still has to look. There are no accounts and no email addresses, and the
domain must stay in one file (ADR-0026, ADR-0027).

## Decision

- The watch page links to a Telegram bot with a code. The browser makes the
  code from the page key with two hashes, and the engine makes the same code
  from the id it keeps. The code cannot open or stop the watch.
- A code works once, from a private chat. That chat gets one message for a
  read that found a change, and one when the watch ends. No message names the
  domain.
- Of a chat, the engine keeps its number and its language. Both are deleted
  when the watch ends, on `/stop`, or when the chat blocks the bot. `/stop`
  ends the messages, not the watch.
- The engine on the host reads the bot's messages and sends its own. The
  public service gets no token, no new route and no new mount; it passes on
  one word, on or off, with the result.
- A message leaves the waiting list before it is sent. When Telegram says
  "later" it goes back; when nobody knows whether it arrived, it does not. We
  prefer a lost message to a repeated one: the page still has the change.
- A failure at Telegram never stops a read. It is named by a code, because
  the request address holds the token.
- `pantau.telegram.bot` is empty by default, and then nothing is shown and
  nothing is called. `pantau.telegram.henti_fail` is a separate off switch.

## Consequences

- The engine runs in minutes 0 to 40 of each hour, so the bot's first reply
  can take up to 20 minutes. The page says so.
- While a watch exists and a bot is named, the engine starts every minute
  instead of only when a read is due.
- Telegram knows which chat asked for a watch and when something changed. It
  does not learn the domain.
- After `/stop` the same watch cannot be connected again.

## To turn on

Save the bot's token in `pantau.telegram.token_fail` (mode 0600), set
`pantau.telegram.bot`, and build the pages.

## Rollback

Set `pantau.telegram.bot` to empty and build the pages. Watches go on.
