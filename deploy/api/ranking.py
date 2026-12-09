"""Недельные отметки за игровые действия, общие для всех профилей аккаунта."""
from datetime import datetime, timedelta, timezone


def week(instant):
    today = datetime.fromtimestamp(instant, timezone.utc).date()
    return today, today - timedelta(days=today.weekday())


def record_marks(conn, user_id, previous, current, instant):
    today, monday = week(instant)
    lower_ms = int(datetime.combine(monday, datetime.min.time(), timezone.utc).timestamp()) * 1000
    upper_ms = (instant + 300) * 1000
    marks = set()

    def credit(action, timestamp):
        if lower_ms <= timestamp <= upper_ms:
            day = datetime.fromtimestamp(timestamp / 1000, timezone.utc).date()
            marks.add((min(today, day).isoformat(), action))

    for entry in current["ledger"][len(previous["ledger"]):]:
        if entry["type"] == "SAVINGS_DEPOSIT" and entry["savingsDelta"] > 0:
            credit("savings", entry["createdAt"])
    for attempt in current["attempts"][len(previous["attempts"]):]:
        if attempt["outcome"] == "SUCCESS":
            credit("lesson", attempt["createdAt"])

    # У периода нет времени подтверждения плана — берём день приёма сохранения.
    confirmed = {item["number"] for item in previous["periods"] if item["phase"] != "PLANNING"}
    if any(item["phase"] in ("ACTIVE", "CLOSED") and item["number"] not in confirmed
           and all((item[field] or 0) > 0 for field in ("plannedNeeds", "plannedWants", "plannedSavings"))
           for item in current["periods"]):
        marks.add((today.isoformat(), "plan"))

    if marks:
        conn.execute("DELETE FROM ranking_marks WHERE day < ?", (monday.isoformat(),))
        conn.executemany("""
            INSERT OR IGNORE INTO ranking_marks(user_id, day, action, character) VALUES (?,?,?,?)
        """, [(user_id, day, action, current["profile"]["petCharacter"]) for day, action in marks])


def ranking(conn, user, instant):
    today, monday = week(instant)
    ends = monday + timedelta(days=6)
    enabled = conn.execute("SELECT 1 FROM ranking_participants WHERE user_id=?", (user["id"],)).fetchone() is not None
    rows = conn.execute("""
        WITH participants AS (
            SELECT id, login FROM users WHERE id = :owner
            UNION ALL
            SELECT u.id, u.login
              FROM friendships f
              JOIN users u ON u.id = CASE WHEN f.sender_id = :owner THEN f.recipient_id ELSE f.sender_id END
              JOIN ranking_participants p ON p.user_id = u.id
             WHERE :enabled AND f.accepted = 1 AND (f.sender_id = :owner OR f.recipient_id = :owner)
        )
        SELECT u.id, u.login, m.day, m.action, m.character
          FROM participants u
          LEFT JOIN ranking_marks m ON m.user_id = u.id AND m.day BETWEEN :monday AND :today
         ORDER BY u.id, m.day DESC, m.action
    """, {"owner": user["id"], "enabled": enabled, "monday": monday.isoformat(), "today": today.isoformat()})
    by_id = {}
    actions = []
    for row in rows:
        player = by_id.setdefault(row["id"], {
            "login": row["login"], "points": 0, "self": row["id"] == user["id"], "character": row["character"],
        })
        if row["action"] is not None:
            player["points"] += 1
            if player["self"] and row["day"] == today.isoformat():
                actions.append(row["action"])

    players = list(by_id.values())
    players.sort(key=lambda player: (-player["points"], player["login"]))
    place, last_points = 0, None
    for index, player in enumerate(players, 1):
        if player["points"] != last_points:
            place, last_points = index, player["points"]
        player["place"] = place
    return {
        "enabled": enabled, "startsOn": monday.isoformat(), "endsOn": ends.isoformat(),
        "daysRemaining": (ends - today).days, "actionsToday": actions, "players": players,
    }
