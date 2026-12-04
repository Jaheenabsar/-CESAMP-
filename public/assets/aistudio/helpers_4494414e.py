import os, random, time, uuid
import bcrypt
from datetime import datetime, date
from functools import wraps
from flask import session, redirect, url_for, flash, current_app
from werkzeug.utils import secure_filename

DASHBOARDS = {
    "admin": "admin_dashboard",
    "organizer": "organizer_dashboard",
    "faculty": "faculty_dashboard",
}


def dashboard_endpoint(role):
    """Same role -> dashboard mapping as the PHP login switch()."""
    return DASHBOARDS.get(role, "participant_dashboard")


def login_required(f):
    @wraps(f)
    def wrapper(*a, **kw):
        if "user_id" not in session:
            flash("Please login first", "danger")
            return redirect(url_for("index"))
        return f(*a, **kw)
    return wrapper


def role_required(*roles):
    def deco(f):
        @wraps(f)
        @login_required
        def wrapper(*a, **kw):
            if session.get("role") not in roles:
                flash("Access denied", "danger")
                return redirect(url_for("index"))
            return f(*a, **kw)
        return wrapper
    return deco


def time_ago(dt):
    if not dt:
        return ""
    secs = int((datetime.now() - dt).total_seconds())
    if secs < 60:
        return "Just now"
    if secs < 3600:
        return f"{secs // 60} min ago"
    if secs < 86400:
        return f"{secs // 3600} hrs ago"
    return f"{secs // 86400} days ago"


def format_date(d):
    if not d:
        return ""
    if isinstance(d, str):
        d = datetime.fromisoformat(d)
    return d.strftime("%d %b %Y")


def generate_reg_number(event_id, user_id):
    return f"EMS-{date.today().year}-E{event_id}-P{user_id}-{random.randint(1000, 9999)}"


def upload_file(file, folder="posters"):
    """Port of uploadFile(): returns saved filename or None."""
    if not file or not file.filename:
        return None
    ext = file.filename.rsplit(".", 1)[-1].lower()
    if ext not in current_app.config["ALLOWED_UPLOADS"]:
        return None
    name = f"{uuid.uuid4().hex[:13]}_{int(time.time())}.{ext}"
    file.save(os.path.join(current_app.config["UPLOAD_FOLDER"], folder, secure_filename(name)))
    return name


def hash_password(plain):
    """bcrypt - same algorithm as PHP password_hash(), so existing DB users still work."""
    return bcrypt.hashpw(plain.encode(), bcrypt.gensalt()).decode()


def verify_password(plain, hashed):
    # PHP writes $2y$, Python's bcrypt reads the identical $2b$ format
    try:
        return bcrypt.checkpw(plain.encode(), hashed.replace("$2y$", "$2b$", 1).encode())
    except ValueError:
        return False
