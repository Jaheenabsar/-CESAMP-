"""MySQL helpers - Python equivalents of the PHP helpers in includes/dbconnect.php.
All queries use parameters (%s), which also fixes the SQL-injection risk of the PHP version."""
import pymysql
from pymysql.cursors import DictCursor
from flask import g, current_app


def get_conn():
    if "db" not in g:
        c = current_app.config
        g.db = pymysql.connect(
            host=c["DB_HOST"], port=c["DB_PORT"], user=c["DB_USER"],
            password=c["DB_PASS"], database=c["DB_NAME"],
            charset="utf8mb4", cursorclass=DictCursor, autocommit=True,
        )
    return g.db


def close_conn(_exc=None):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def fetch_all(sql, args=None):
    with get_conn().cursor() as cur:
        cur.execute(sql, args or ())
        return cur.fetchall()


def fetch_one(sql, args=None):
    with get_conn().cursor() as cur:
        cur.execute(sql, args or ())
        return cur.fetchone()


def execute(sql, args=None):
    """Run INSERT/UPDATE/DELETE and return the new row id (0 for updates)."""
    with get_conn().cursor() as cur:
        cur.execute(sql, args or ())
        return cur.lastrowid


def add_notification(user_id, title, message, ntype="info", link=""):
    execute(
        "INSERT INTO notifications (user_id, title, message, type, link) VALUES (%s,%s,%s,%s,%s)",
        (user_id, title, message, ntype, link),
    )
