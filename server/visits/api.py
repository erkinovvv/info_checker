"""Локальная выдача кодов оператором и погашение через HTTP. Не часть web/."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

LIFETIME_SECONDS = 15 * 60
IDENTIFIER = re.compile(r"[A-Za-z0-9_-]{1,64}")


def connect(path: Path) -> sqlite3.Connection:
    db = sqlite3.connect(path)
    db.execute("PRAGMA foreign_keys = ON")
    return db


def digest(code: str) -> bytes:
    return hashlib.sha256(code.encode("ascii")).digest()


def issue(db: sqlite3.Connection, args: argparse.Namespace) -> dict:
    if not all(IDENTIFIER.fullmatch(key) for key in (args.place, args.service, args.source)):
        raise SystemExit("Нужны технические идентификаторы: A-Z, a-z, 0-9, _ или -, до 64 знаков.")
    try:
        ZoneInfo(args.zone)
    except (ZoneInfoNotFoundError, ValueError):
        raise SystemExit("Неизвестный часовой пояс объекта.") from None
    code = secrets.token_urlsafe(24)
    with db:
        db.execute("BEGIN IMMEDIATE")
        now = int(time.time())
        expires = now + LIFETIME_SECONDS
        result = db.execute(
            """INSERT INTO visits
               (code_hash, place_id, service, source_id, time_zone, issued_at, expires_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(place_id, service, source_id) DO UPDATE SET
                 code_hash = excluded.code_hash, time_zone = excluded.time_zone,
                 issued_at = excluded.issued_at, expires_at = excluded.expires_at
               WHERE visits.redeemed_at IS NULL AND visits.expires_at <= excluded.issued_at""",
            (digest(code), args.place, args.service, args.source, args.zone, now, expires),
        )
        if result.rowcount != 1:
            raise SystemExit("Код для этого визита и услуги уже выдан.")
    return {"code": code, "expiresAt": datetime.fromtimestamp(expires, timezone.utc).isoformat()}


def valid_request(data: object) -> bool:
    return (
        isinstance(data, dict)
        and data.keys() == {"code", "placeId", "service", "status"}
        and all(isinstance(value, str) for value in data.values())
        and all(IDENTIFIER.fullmatch(data[k]) for k in ("code", "placeId", "service"))
        and data["status"] in ("open", "closed")
    )


def redeem(path: Path, data: dict) -> dict | None:
    with closing(connect(path)) as db, db:
        # Проверяем срок после получения блокировки, а не до ожидания другого запроса.
        db.execute("BEGIN IMMEDIATE")
        now = int(time.time())
        visit = db.execute(
            """UPDATE visits SET redeemed_at = ?
               WHERE code_hash = ? AND place_id = ? AND service = ?
                 AND redeemed_at IS NULL AND issued_at <= ? AND ? < expires_at
               RETURNING id, source_id, time_zone""",
            (now, digest(data["code"]), data["placeId"], data["service"], now, now),
        ).fetchone()
        if visit is None:
            return None
        visit_id, source, zone = visit
        db.execute("INSERT INTO reports (visit_id, status) VALUES (?, ?)", (visit_id, data["status"]))
        utc = datetime.fromtimestamp(now, timezone.utc)
        local = utc.astimezone(ZoneInfo(zone))
    return {
        "ok": True,
        "reason": "Визит учтён.",
        "placeId": data["placeId"],
        "service": data["service"],
        "atUtc": utc.isoformat(),
        "timeZone": zone,
        "localDate": local.date().isoformat(),
        "report": {
            "sourceId": source,
            "at": local.hour * 60 + local.minute,
            "status": data["status"],
            "verified": True,
        },
    }


class Handler(BaseHTTPRequestHandler):
    timeout = 5

    def log_message(self, *_args):
        # Не сохраняем адреса посетителей или содержимое запросов.
        pass

    def respond(self, status: int, data: dict):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def reject(self, status: int, reason: str):
        self.respond(status, {"ok": False, "report": None, "reason": reason})

    def do_POST(self):
        if self.path != "/redeem":
            return self.reject(404, "Нет такого пути.")
        if self.headers.get_content_type() != "application/json":
            return self.reject(415, "Ожидается JSON.")
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 1024:
                return self.reject(400, "Недопустимая длина запроса.")
            data = json.loads(self.rfile.read(size).decode())
        except (ValueError, RecursionError):
            return self.reject(400, "Некорректный JSON.")
        if not valid_request(data):
            return self.reject(400, "Передайте только код, место, услугу и статус.")
        try:
            result = redeem(self.server.database, data)
        except sqlite3.Error:
            return self.reject(500, "Не удалось сохранить сообщение.")
        if result is None:
            return self.reject(409, "Код не подходит, уже использован или истёк.")
        self.respond(201, result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", required=True, type=Path, help="Файл SQLite вне web/")
    commands = parser.add_subparsers(dest="command", required=True)
    operator = commands.add_parser("issue", help="Выдать код на визит группы")
    operator.add_argument("place")
    operator.add_argument("service")
    operator.add_argument("source", help="Обезличенный идентификатор визита")
    operator.add_argument("--zone", default="Asia/Tashkent")
    server = commands.add_parser("serve", help="Принимать погашения на 127.0.0.1")
    server.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()

    os.umask(0o077)
    with closing(connect(args.db)) as db:
        db.executescript(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))
        if args.command == "issue":
            print(json.dumps(issue(db, args)))
            return
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as http:
        http.database = args.db
        print(json.dumps({"url": f"http://127.0.0.1:{http.server_port}"}), flush=True)
        http.serve_forever()


if __name__ == "__main__":
    main()
