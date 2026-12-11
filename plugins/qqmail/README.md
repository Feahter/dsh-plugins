# QQ Mail Assistant (dsh-qqmail)

A DSH plugin that turns a neglected QQ Mail inbox into one short daily brief: it triages unseen mail into **actionable / newsletter-noise / verification-code** buckets, reads the messages you care about, and only ever changes mailbox state after an explicit confirmation.

The plugin ships six agent tools and one IMAP engine. Credentials stay in a local file read by the engine; the model only ever sees a masked address.

## Install

From the plugin market: add `https://raw.githubusercontent.com/Feahter/dsh-plugins/main/index.json`, then install **QQ Mail Assistant**.

## Credentials (one-time)

QQ Mail requires an authorization code, not your login password: web QQ Mail → Settings → Account → enable **IMAP/SMTP service** → generate an authorization code.

```bash
mkdir -p ~/.dsh/qqmail
printf '{"email":"123456789@qq.com","authcode":"<authorization code>"}' > ~/.dsh/qqmail/credentials.json
chmod 600 ~/.dsh/qqmail/credentials.json
```

Resolution order: `QQMAIL_EMAIL` + `QQMAIL_AUTHCODE` environment variables, then `~/.dsh/qqmail/credentials.json`, then `~/.config/qqmail/credentials.json` (so an existing client setup keeps working). The legacy path is read-only for this plugin: nothing is rewritten without you asking.

## Tools

| Tool | What it does | Mutates |
| --- | --- | --- |
| `qqmail_status` | connectivity, credential source, folder list, INBOX totals | no |
| `qqmail_list` | newest headers of a folder, optional unread-only and `since` filter | no |
| `qqmail_read` | one message: headers, attachment names, text body (truncated) | no |
| `qqmail_triage` | unseen mail in a window → actionable / noise / code + per-sender noise counts | no |
| `qqmail_digest` | the fixed daily brief, saved under `~/.dsh/qqmail/digests/` | no (writes a local file) |
| `qqmail_apply` | `mark-read` or `archive` for explicit UIDs | **yes — requires `confirm: true`** |

Bounds: `limit` 1-200, `days` 1-365 for `qqmail_triage` (1-90 for `qqmail_digest`), `scanLimit` 10-3000, at most 200 UIDs per `qqmail_apply` and at most 40 body previews per scan. A triage call gets a 180 s budget; a hung socket fails the call instead of stalling the session.

## Rules

Classification is data, not code. The bundled `rules.json` holds generic noise domains (LinkedIn, status-page bots, job boards, newsletter platforms), keep domains (GitHub, GitLab, linux.do, Discourse), local-part patterns (`noreply`, `newsletter`, `support`…), subject patterns and verification-code patterns.

Override without touching the plugin: write `~/.dsh/qqmail/rules.json` with any subset of those keys; lists are additive.

## Boundaries

- Moves, never deletes permanently: archive copies the message to `Archive`, flags `\Seen`, then `UID EXPUNGE` removes exactly those UIDs from the source folder. When the server does not advertise `UIDPLUS`, archive refuses (error code `unsupported`) instead of running a mailbox-wide `EXPUNGE` that would also drop messages another client flagged.
- Never sends mail and never creates drafts — this version is triage and cleanup only.
- Never returns the authorization code; `qqmail_status` reports only which source it used.
- The archive folder must already exist; a missing folder fails loudly instead of inventing one.
- QQ Mail server-side rules (its own spam filter) are untouched.

## Daily digest

`qqmail_digest` writes `~/.dsh/qqmail/digests/YYYY-MM-DD-HHmm.md` and returns the Markdown. Content: account (masked), window, bucket counts, a table of actionable mail with one-line previews, and the loudest noise senders.

The fixed process around it — when to run, what to check, what never to do — is in [docs/WORKFLOW.md](docs/WORKFLOW.md).

## Data

- `~/.dsh/qqmail/credentials.json` — optional credential file (chmod 600).
- `~/.dsh/qqmail/rules.json` — optional rule overrides.
- `~/.dsh/qqmail/digests/` — generated Markdown briefs.

Nothing leaves the machine except IMAP traffic to `imap.qq.com:993`.

## Requirements

Node >= 22.15, `python3` on `PATH` (standard library only; override with `QQMAIL_PYTHON`), DSH >= 0.2.1-rc.4.

## License

MIT
