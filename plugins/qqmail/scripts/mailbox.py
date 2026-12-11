#!/usr/bin/env python3
"""mailbox.py - IMAP engine for the DSH qqmail plugin.

Contract: one JSON object on stdin, one JSON object on stdout.
No third-party dependencies; Python 3.9+ standard library only.

Commands
  status   -> account, folders, inbox counters
  list     -> header rows for a folder (recent / unread / since)
  read     -> one message, decoded text body, bounded
  triage   -> classify unread mail into noise / code / keep, with sender buckets
  apply    -> mark-read or archive a bounded set of UIDs (caller must confirm)
  probe    -> connectivity only (login + select INBOX)

Credentials resolve in this order:
  1. env QQMAIL_EMAIL + QQMAIL_AUTHCODE
  2. ~/.dsh/qqmail/credentials.json   {"email": "...", "authcode": "..."}
  3. ~/.config/qqmail/credentials.json
"""
import base64
import email
import imaplib
import json
import os
import re
import ssl
import sys
import time
from collections import Counter
from email.header import decode_header, make_header
from email.utils import parsedate_to_datetime

IMAP_HOST = os.environ.get("QQMAIL_IMAP_HOST", "imap.qq.com")
IMAP_PORT = int(os.environ.get("QQMAIL_IMAP_PORT", "993"))
SOCKET_TIMEOUT = int(os.environ.get("QQMAIL_TIMEOUT", "60"))
CRED_PATHS = [
    os.path.expanduser("~/.dsh/qqmail/credentials.json"),
    os.path.expanduser("~/.config/qqmail/credentials.json"),
]
PLUGIN_RULES = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "rules.json")
USER_RULES = os.path.expanduser("~/.dsh/qqmail/rules.json")

DEFAULT_RULES = {
    "noiseDomains": [],
    "keepDomains": [],
    "noiseLocalparts": ["noreply", "no-reply", "notifications?", "newsletter", "marketing",
                        "updates?", "support", "hello", "info", "service", "bounce", "mailer",
                        "postmaster", "webmaster", "do-not-reply", "donotreply"],
    "keepSubject": [],
    "noiseSubject": [],
    "codeSubject": ["\u9a8c\u8bc1\u7801", "verification code", "code is", "\u8ba4\u8bc1\u7801", "one-time passcode"],
}


class MailError(Exception):
    def __init__(self, message, code="mail-error"):
        super().__init__(message)
        self.code = code


# ------------------------------------------------------------------ helpers

def emit(payload, code=0):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False))
    sys.stdout.write("\n")
    sys.stdout.flush()
    sys.exit(code)


def fail(message, code="mail-error"):
    emit({"ok": False, "error": {"message": message, "code": code}}, 1)


def creds():
    email_addr = os.environ.get("QQMAIL_EMAIL", "").strip()
    auth = os.environ.get("QQMAIL_AUTHCODE", "").strip()
    if email_addr and auth:
        return email_addr, auth, "env"
    for path in CRED_PATHS:
        if not os.path.exists(path):
            continue
        try:
            with open(path, "r", encoding="utf-8") as handle:
                data = json.load(handle)
        except Exception as exc:  # noqa: BLE001 - bad file must not leak contents
            raise MailError("cannot read credentials file %s: %s" % (path, exc), "bad-credentials")
        if data.get("email") and data.get("authcode"):
            return str(data["email"]).strip(), str(data["authcode"]).strip(), path
    raise MailError(
        "No QQ mailbox credentials. Write {\"email\":\"...\",\"authcode\":...} to ~/.dsh/qqmail/credentials.json "
        "or set QQMAIL_EMAIL / QQMAIL_AUTHCODE.",
        "missing-credentials",
    )


def rules():
    merged = {key: list(value) for key, value in DEFAULT_RULES.items()}
    for path in (PLUGIN_RULES, USER_RULES):
        if not os.path.exists(path):
            continue
        try:
            with open(path, "r", encoding="utf-8") as handle:
                extra = json.load(handle)
        except Exception:  # noqa: BLE001 - a broken user rules file only loses overrides
            continue
        for key, value in extra.items():
            if isinstance(value, list):
                merged.setdefault(key, [])
                for item in value:
                    if isinstance(item, str) and item not in merged[key]:
                        merged[key].append(item)
    return merged


def decode_header_value(raw):
    if not raw:
        return ""
    try:
        return re.sub(r"\s+", " ", str(make_header(decode_header(raw)))).strip()
    except Exception:  # noqa: BLE001 - undecodable header keeps raw text
        return re.sub(r"\s+", " ", str(raw)).strip()


def address_of(value):
    match = re.search(r"[\w.+-]+@[\w.-]+", value or "")
    return match.group(0).lower() if match else ""


def display_name(value, fallback):
    head = (value or "").split("<")[0].strip().strip('"').strip()
    return head[:60] if head else fallback


def connect():
    email_addr, auth, _source = creds()
    try:
        client = imaplib.IMAP4_SSL(
            IMAP_HOST,
            IMAP_PORT,
            ssl_context=ssl.create_default_context(),
            timeout=SOCKET_TIMEOUT,
        )
    except Exception as exc:  # noqa: BLE001 - network failures are reported verbatim
        raise MailError("cannot reach %s:%s: %s" % (IMAP_HOST, IMAP_PORT, exc), "network")
    client.login(email_addr, auth)
    return client, email_addr


def modified_utf7(text):
    """Encode a mailbox name into IMAP modified UTF-7 (RFC 3501 §5.1.3)."""
    out = []
    pending = []

    def flush():
        if not pending:
            return
        chunk = base64.b64encode("".join(pending).encode("utf-16-be")).decode("ascii")
        out.append("&" + chunk.rstrip("=").replace("/", ",") + "-")
        del pending[:]

    for char in text:
        if 0x20 <= ord(char) <= 0x7E:
            flush()
            out.append("&-" if char == "&" else char)
        else:
            pending.append(char)
    flush()
    return "".join(out)


def from_modified_utf7(text):
    """Decode RFC 3501 modified UTF-7 back to readable text for display."""
    def repl(match):
        payload = match.group(1)
        if payload == "":
            return "&"
        try:
            raw = base64.b64decode(payload.replace(",", "/") + "=" * (-len(payload) % 4))
            return raw.decode("utf-16-be")
        except Exception:  # noqa: BLE001 - keep the encoded form when it cannot decode
            return match.group(0)

    return re.sub(r"&([A-Za-z0-9+,-]*)-", repl, text)


def select(client, folder, readonly=True):
    name = folder if folder.upper() == "INBOX" else modified_utf7(folder)
    typ, data = client.select(name, readonly=readonly)
    if typ != "OK":
        raise MailError("cannot open folder %s: %s" % (folder, data), "folder")
    return int(data[0])


def fetch_headers(client, uids):
    """Return (rows, failed) where failed counts messages the server did not return.

    A partial fetch is reported instead of being silently treated as "no such mail":
    the caller surfaces the count so an incomplete scan never looks complete.
    """
    if not uids:
        return [], 0
    rows = []
    failed = 0
    for start in range(0, len(uids), 100):
        chunk = uids[start:start + 100]
        typ, data = client.uid(
            "fetch", ",".join(chunk),
            "(BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID)])",
        )
        if typ != "OK":
            failed += len(chunk)
            continue
        seen = 0
        for item in data:
            if not isinstance(item, tuple):
                continue
            uid = item[0].split()[2].decode()
            message = email.message_from_bytes(item[1])
            sender = decode_header_value(message.get("From"))
            seen += 1
            rows.append({
                "uid": uid,
                "from": sender,
                "fromName": display_name(sender, address_of(sender)),
                "addr": address_of(sender),
                "subject": decode_header_value(message.get("Subject")),
                "date": (message.get("Date") or "").strip(),
                "messageId": (message.get("Message-ID") or "").strip(),
            })
        failed += max(0, len(chunk) - seen)
    return rows, failed


def fetch_body(client, uid, limit=8000):
    typ, data = client.uid("fetch", uid, "(RFC822)")
    if typ != "OK":
        raise MailError("cannot read uid %s" % uid, "not-found")
    for item in data:
        if not isinstance(item, tuple):
            continue
        message = email.message_from_bytes(item[1])
        body = ""
        attachments = []
        if message.is_multipart():
            for part in message.walk():
                filename = part.get_filename()
                if filename:
                    attachments.append(decode_header_value(filename))
                    continue
                if part.get_content_type() != "text/plain":
                    continue
                if "attachment" in str(part.get("Content-Disposition") or ""):
                    continue
                try:
                    body += part.get_payload(decode=True).decode(part.get_content_charset() or "utf-8", "replace")
                except Exception:  # noqa: BLE001 - a broken part is skipped
                    continue
                if len(body) > limit:
                    break
        else:
            try:
                body = message.get_payload(decode=True).decode(
                    message.get_content_charset() or "utf-8", "replace")
            except Exception:  # noqa: BLE001
                body = str(message.get_payload())
        body = re.sub(r"\r\n", "\n", body)
        body = re.sub(r"[ \t]+\n", "\n", body)
        body = re.sub(r"\n{3,}", "\n\n", body).strip()
        return {
            "from": decode_header_value(message.get("From")),
            "to": decode_header_value(message.get("To")),
            "subject": decode_header_value(message.get("Subject")),
            "date": (message.get("Date") or "").strip(),
            "attachments": attachments[:20],
            "body": body[:limit],
            "truncated": len(body) > limit,
        }
    raise MailError("uid %s has no payload" % uid, "not-found")


def compact_text(body, limit=280):
    text = re.sub(r"https?://\S+", "[link]", body or "")
    text = re.sub(r"\s+", " ", text).strip()
    return text[:limit]


def classify(row, cfg):
    addr = row["addr"]
    domain = addr.split("@")[-1] if "@" in addr else ""
    local = addr.split("@")[0] if "@" in addr else ""
    subject = row["subject"] or ""
    for pattern in cfg["keepSubject"]:
        if re.search(pattern, subject, re.I):
            return "keep"
    for pattern in cfg["noiseSubject"]:
        if re.search(pattern, subject, re.I):
            return "noise"
    for entry in cfg["keepDomains"]:
        if domain and (domain == entry or domain.endswith("." + entry)):
            return "keep"
    for entry in cfg["noiseDomains"]:
        if domain and (domain == entry or domain.endswith("." + entry)):
            return "code" if _is_code(subject, cfg) else "noise"
    for pattern in cfg["noiseLocalparts"]:
        if re.fullmatch(pattern, local or "", re.I):
            return "code" if _is_code(subject, cfg) else "noise"
    if _is_code(subject, cfg):
        return "code"
    return "keep"


def _is_code(subject, cfg):
    return any(re.search(pattern, subject or "", re.I) for pattern in cfg["codeSubject"])


# ----------------------------------------------------------------- commands

def cmd_probe(_args, client, email_addr):
    count = select(client, "INBOX")
    return {"ok": True, "account": email_addr, "inbox": count, "capabilities": client.capabilities}


def cmd_status(_args, client, email_addr):
    typ, listing = client.list()
    folders = []
    if typ == "OK":
        for raw in listing:
            line = raw.decode("utf-8", "replace")
            match = re.search(r'"/" (.*)$', line) or re.search(r'"([^"]*)"$', line)
            if match:
                folders.append(from_modified_utf7(match.group(1).strip().strip('"')))
    typ, data = client.status("INBOX", "(MESSAGES UNSEEN)")
    counts = {"total": None, "unread": None}
    if typ == "OK" and data and data[0]:
        text = data[0].decode()
        total = re.search(r"MESSAGES (\d+)", text)
        unseen = re.search(r"UNSEEN (\d+)", text)
        counts = {"total": int(total.group(1)) if total else None,
                  "unread": int(unseen.group(1)) if unseen else None}
    return {
        "ok": True,
        "account": email_addr,
        "credentialSource": creds()[2],
        "folders": folders,
        "inbox": counts,
    }


def cmd_list(args, client, _email_addr):
    folder = str(args.get("folder") or "INBOX")
    limit = max(1, min(int(args.get("limit") or 20), 200))
    unread = bool(args.get("unread"))
    since = args.get("since")
    total = select(client, folder)
    criteria = ["UNSEEN" if unread else "ALL"]
    if since:
        criteria.append("SINCE " + str(since))
    typ, data = client.uid("search", None, *criteria)
    uids = data[0].split() if data and data[0] else []
    selected = [u.decode() for u in uids[-limit:]]
    rows, failed = fetch_headers(client, selected)
    return {
        "ok": True,
        "folder": folder,
        "fetchFailed": failed,
        "total": total,
        "matched": len(uids),
        "items": sorted(rows, key=lambda r: int(r["uid"]), reverse=True),
    }


def cmd_read(args, client, _email_addr):
    uid = str(args.get("uid") or "").strip()
    if not uid.isdigit():
        raise MailError("uid must be numeric", "invalid-argument")
    folder = str(args.get("folder") or "INBOX")
    limit = max(500, min(int(args.get("bodyLimit") or 8000), 50000))
    select(client, folder)
    payload = fetch_body(client, uid, limit)
    payload["ok"] = True
    payload["uid"] = uid
    return payload


def cmd_triage(args, client, _email_addr):
    cfg = rules()
    days = max(1, min(int(args.get("days") or 14), 365))
    scan_limit = max(10, min(int(args.get("scanLimit") or 400), 3000))
    max_bodies = max(0, min(int(args.get("maxBodies") or 8), 40))
    select(client, "INBOX")
    since = time.strftime("%d-%b-%Y", time.gmtime(time.time() - days * 86400))
    typ, data = client.uid("search", None, "UNSEEN", "SINCE", since)
    uids = [u.decode() for u in data[0].split()] if data and data[0] else []
    if scan_limit and len(uids) > scan_limit:
        uids = uids[-scan_limit:]
    rows, fetch_failed = fetch_headers(client, uids)
    keepers, code_rows = [], []
    noise = Counter()
    for row in rows:
        bucket = classify(row, cfg)
        if bucket == "noise":
            noise[(row["addr"], row["fromName"])] += 1
        elif bucket == "code":
            code_rows.append(row)
        else:
            keepers.append(row)
    # Sort by a real timestamp: header Date strings mix timezones and formats, so a
    # lexical sort would put Friday before Wednesday. Unparseable dates fall back
    # to the UID, which is monotonic within a mailbox.
    def recency(row):
        try:
            stamp = parsedate_to_datetime(row["date"])
            return stamp.timestamp()
        except Exception:  # noqa: BLE001 - keep unparseable rows in a stable order
            return float("-inf") + int(row["uid"])

    keepers.sort(key=recency, reverse=True)
    for row in keepers[:max_bodies]:
        try:
            detail = fetch_body(client, row["uid"], 4000)
        except MailError:
            continue
        row["preview"] = compact_text(detail["body"])
        row["attachments"] = detail["attachments"]
    return {
        "ok": True,
        "account": _email_addr,
        "windowDays": days,
        "scanned": len(rows),
        "fetchFailed": fetch_failed,
        "buckets": {"keep": len(keepers), "noise": sum(noise.values()), "code": len(code_rows)},
        "noiseTop": [{"addr": addr, "name": name, "count": count}
                     for (addr, name), count in noise.most_common(20)],
        "actionable": keepers[:40],
        "codes": code_rows[:10],
        "rulesUsed": {"noiseDomains": len(cfg["noiseDomains"]), "keepDomains": len(cfg["keepDomains"])},
    }


def cmd_apply(args, client, _email_addr):
    action = str(args.get("action") or "")
    if action not in ("mark-read", "archive"):
        raise MailError('action must be "mark-read" or "archive"', "invalid-argument")
    if not args.get("confirm"):
        raise MailError("refusing to change mailbox state without confirm: true", "confirmation-required")
    raw = args.get("uids") or []
    if not isinstance(raw, list) or not raw:
        raise MailError("uids must be a non-empty array", "invalid-argument")
    uids = [str(u).strip() for u in raw if str(u).strip().isdigit()][:200]
    if not uids:
        raise MailError("uids must contain numeric UIDs", "invalid-argument")
    folder = str(args.get("folder") or "INBOX")
    target = str(args.get("archiveFolder") or "Archive")
    capabilities = [str(c).upper() for c in (client.capabilities or ())]
    # UID EXPUNGE is the only way to remove exactly the messages we flag. Without
    # UIDPLUS a plain EXPUNGE also drops \Deleted messages flagged by another
    # client, so archive refuses instead of deleting someone else's mail.
    if action == "archive" and "UIDPLUS" not in capabilities:
        raise MailError(
            "this server does not advertise UIDPLUS, so archive cannot remove exactly the requested "
            "messages; refusing rather than running a mailbox-wide EXPUNGE",
            "unsupported")
    select(client, folder, readonly=False)
    uid_set = ",".join(uids)
    if action == "archive":
        typ, data = client.uid("copy", uid_set, modified_utf7(target))
        if typ != "OK":
            raise MailError("cannot copy to %s (create the folder first): %s" % (target, data), "folder")
    typ, data = client.uid("store", uid_set, "+FLAGS.SILENT", "(\\Seen)")
    if typ != "OK":
        raise MailError("server refused the \\Seen flag: %s" % (data,), "imap")
    if action == "archive":
        typ, data = client.uid("store", uid_set, "+FLAGS.SILENT", "(\\Deleted)")
        if typ != "OK":
            raise MailError("server refused the \\Deleted flag: %s" % (data,), "imap")
        typ, data = client.uid("expunge", uid_set)
        if typ != "OK":
            raise MailError("UID EXPUNGE failed, messages stay in the source folder: %s" % (data,), "imap")
    return {
        "ok": True,
        "action": action,
        "applied": uids,
        "count": len(uids),
        "archiveFolder": target if action == "archive" else None,
        "note": "archive copies to the target folder, then removes the source copy" if action == "archive"
                else "flagged \\Seen only; nothing was moved or deleted",
    }


COMMANDS = {
    "probe": cmd_probe,
    "status": cmd_status,
    "list": cmd_list,
    "read": cmd_read,
    "triage": cmd_triage,
    "apply": cmd_apply,
}


def main():
    raw = sys.stdin.read()
    try:
        args = json.loads(raw or "{}")
    except Exception:  # noqa: BLE001
        fail("stdin must be a JSON object", "invalid-argument")
    command = str(args.get("cmd") or "")
    handler = COMMANDS.get(command)
    if not handler:
        fail("unknown cmd %r; expected one of %s" % (command, ", ".join(sorted(COMMANDS))), "invalid-argument")
    client = None
    try:
        client, email_addr = connect()
        result = handler(args, client, email_addr)
    except MailError as exc:
        try:
            if client is not None:
                client.logout()
        except Exception:  # noqa: BLE001
            pass
        fail(str(exc), exc.code)
    except Exception as exc:  # noqa: BLE001 - surface the real reason, never a traceback
        try:
            if client is not None:
                client.logout()
        except Exception:  # noqa: BLE001
            pass
        fail("%s: %s" % (type(exc).__name__, exc), "imap")
    try:
        client.logout()
    except Exception:  # noqa: BLE001
        pass
    emit(result)


if __name__ == "__main__":
    main()
