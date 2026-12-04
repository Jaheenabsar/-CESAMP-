"""Campus ESAMP - Flask version (ported from the PHP project)."""
from flask import (Flask, render_template, request, redirect, url_for,
                   session, flash, abort)
import re

from config import Config
import db
from helpers import (login_required, role_required, dashboard_endpoint,
                     time_ago, format_date, hash_password, verify_password)

app = Flask(__name__)
app.config.from_object(Config)
app.teardown_appcontext(db.close_conn)

EVENT_IMGS = ["techfest1.jpg", "cultural1.jpg", "sports1.jpg", "seminar1.jpg",
              "workshop1.jpg", "conference1.jpg", "event1.jpg", "event2.jpg",
              "event3.jpg", "stage1.jpg"]
GALLERY = ["event1.jpg", "event2.jpg", "event3.jpg", "college1.jpg", "college2.jpg",
           "students1.jpg", "students2.jpg", "conference1.jpg", "stage1.jpg", "techfest1.jpg"]
ROLES = {"participant": ("🎓", "Participant", "Browse & register for events"),
         "organizer": ("📋", "Organizer", "Create & manage events"),
         "faculty": ("👨‍🏫", "Faculty", "Coordinate & approve events"),
         "judge": ("⚖️", "Judge", "Evaluate competitions")}
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@app.context_processor
def inject_globals():
    """Replaces the PHP header.php logic: unread count + latest notifications for the navbar."""
    ctx = {"SITE_NAME": app.config["SITE_NAME"], "time_ago": time_ago,
           "format_date": format_date, "now_year": __import__("datetime").date.today().year, "unread_count": 0, "notifications": []}
    uid = session.get("user_id")
    if uid:
        ctx["unread_count"] = db.fetch_one(
            "SELECT COUNT(*) AS c FROM notifications WHERE user_id=%s AND is_read=0", (uid,))["c"]
        ctx["notifications"] = db.fetch_all(
            "SELECT * FROM notifications WHERE user_id=%s AND is_read=0 "
            "ORDER BY created_at DESC LIMIT 10", (uid,))
    return ctx


# ---------------------------------------------------------------- public pages
@app.route("/")
def index():
    if "user_id" in session:
        return redirect(url_for(dashboard_endpoint(session["role"])))
    featured = db.fetch_all(
        "SELECT e.*, ec.name AS cat_name, ec.color AS cat_color FROM events e "
        "LEFT JOIN event_categories ec ON e.category_id=ec.id "
        "WHERE e.status='active' AND e.is_featured=1 LIMIT 6")
    total_events = db.fetch_one("SELECT COUNT(*) AS c FROM events WHERE status='active'")["c"]
    total_participants = db.fetch_one(
        "SELECT COUNT(*) AS c FROM users WHERE role='participant' AND is_approved=1")["c"]
    categories = db.fetch_all("SELECT * FROM event_categories")
    return render_template("index.html", page_title="Home", featured=featured,
                           total_events=total_events, total_participants=total_participants,
                           categories=categories, imgs=EVENT_IMGS[:6], gallery=GALLERY * 2)


@app.route("/events")
def events():
    cat = request.args.get("cat", type=int, default=0)
    etype = request.args.get("type", "").strip()
    q = request.args.get("q", "").strip()
    where, args = ["e.status='active'"], []
    if cat:
        where.append("e.category_id=%s"); args.append(cat)
    if etype:
        where.append("e.event_type=%s"); args.append(etype)
    if q:
        where.append("(e.title LIKE %s OR e.description LIKE %s OR e.venue LIKE %s)")
        args += [f"%{q}%"] * 3
    rows = db.fetch_all(
        "SELECT e.*, ec.name AS cat_name, ec.color AS cat_color, "
        "(SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.id AND r.status != 'cancelled') AS reg_count "
        "FROM events e LEFT JOIN event_categories ec ON e.category_id=ec.id "
        "WHERE " + " AND ".join(where) + " ORDER BY e.is_featured DESC, e.event_date ASC", args)
    return render_template("events.html", page_title="Browse Events", events=rows,
                           categories=db.fetch_all("SELECT * FROM event_categories"),
                           imgs=EVENT_IMGS, cat_filter=cat, type_filter=etype, search=q,
                           types=["technical", "cultural", "sports", "workshop", "seminar", "hackathon"])


@app.route("/event/<int:event_id>")
def event_detail(event_id):
    ev = db.fetch_one(
        "SELECT e.*, ec.name AS cat_name, u.full_name AS org_name, "
        "(SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.id AND r.status != 'cancelled') AS reg_count "
        "FROM events e LEFT JOIN event_categories ec ON e.category_id=ec.id "
        "LEFT JOIN users u ON e.organizer_id=u.id WHERE e.id=%s", (event_id,))
    if not ev:
        abort(404)
    return render_template("event_detail.html", page_title=ev["title"], ev=ev,
                           img=EVENT_IMGS[event_id % len(EVENT_IMGS)])


# ------------------------------------------------------------------------ auth
@app.route("/login", methods=["GET", "POST"])
def login():
    if "user_id" in session:
        return redirect(url_for("index"))
    error = request.args.get("error", "")
    success = request.args.get("msg", "")
    if request.method == "POST":
        email = request.form.get("email", "").strip()
        password = request.form.get("password", "")
        user = db.fetch_one("SELECT * FROM users WHERE email=%s AND is_active=1", (email,))
        if not user:
            error = "No account found with this email."
        elif not user["is_approved"] and user["role"] != "admin":
            error = "Your account is pending admin approval. Please wait for admin to approve your account."
        elif not verify_password(password, user["password"]):
            error = "Invalid password. Please try again."
        else:
            session.update(user_id=user["id"], full_name=user["full_name"],
                           email=user["email"], role=user["role"],
                           profile_pic=user.get("profile_pic"))
            db.add_notification(user["id"], "Login Successful",
                                f"Welcome back, {user['full_name']}!", "success")
            return redirect(url_for(dashboard_endpoint(user["role"])))
    return render_template("login.html", page_title="Login", error=error, success=success, f=request.form,
                           demos=[("admin@college.edu", "Admin"), ("faculty@college.edu", "Faculty"),
                                  ("organizer@college.edu", "Organizer"), ("participant@college.edu", "Participant")])


@app.route("/register", methods=["GET", "POST"])
def register():
    if "user_id" in session:
        return redirect(url_for("index"))
    error = success = ""
    f = request.form
    if request.method == "POST":
        name, email = f.get("full_name", "").strip(), f.get("email", "").strip()
        pw, confirm, role = f.get("password", ""), f.get("confirm_password", ""), f.get("role", "")
        if len(name) < 3:
            error = "Full name must be at least 3 characters."
        elif not EMAIL_RE.match(email):
            error = "Please enter a valid email address."
        elif len(pw) < 6:
            error = "Password must be at least 6 characters."
        elif pw != confirm:
            error = "Passwords do not match."
        elif role not in ("participant", "organizer", "faculty", "judge"):
            error = "Invalid role selected."
        elif db.fetch_one("SELECT id FROM users WHERE email=%s", (email,)):
            error = "An account with this email already exists."
        else:
            approved = 1 if role == "participant" else 0
            db.execute(
                "INSERT INTO users (full_name,email,password,role,department,phone,is_approved,email_verified) "
                "VALUES (%s,%s,%s,%s,%s,%s,%s,1)",
                (name, email, hash_password(pw), role, f.get("department", ""), f.get("phone", ""), approved))
            if approved:
                success = "Account created! You can now login."
            else:
                success = "Account created! Please wait for admin approval before logging in."
                admin = db.fetch_one("SELECT id FROM users WHERE role='admin' LIMIT 1")
                if admin:
                    db.add_notification(admin["id"], "New User Registration",
                                        f"{name} registered as {role} and needs approval.", "info")
    return render_template("register.html", page_title="Register", error=error, success=success,
                           f=f, roles=ROLES, sel_role=f.get("role") or request.args.get("role", "participant"),
                           departments=["Computer Science", "Electronics", "Mechanical", "Civil",
                                        "Electrical", "Information Technology",
                                        "Business Administration", "Arts & Humanities", "Other"])


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login", msg="Logged out successfully"))


# --------------------------------------------------------------- notifications
@app.route("/notifications")
@login_required
def notifications():
    uid = session["user_id"]
    if request.args.get("mark_all"):
        db.execute("UPDATE notifications SET is_read=1 WHERE user_id=%s", (uid,))
        return redirect(url_for("notifications"))
    rows = db.fetch_all("SELECT * FROM notifications WHERE user_id=%s ORDER BY created_at DESC LIMIT 50", (uid,))
    return render_template("notifications.html", page_title="Notifications", items=rows,
                           icons={"success": "fa-check-circle", "info": "fa-info-circle", "warning": "fa-exclamation-triangle", "error": "fa-times-circle"},
                           colors={"success": "var(--success)", "info": "var(--info)", "warning": "var(--warning)", "error": "var(--danger)"})


@app.route("/mark_read")
@login_required
def mark_read():
    db.execute("UPDATE notifications SET is_read=1 WHERE user_id=%s", (session["user_id"],))
    return redirect(url_for("notifications"))


# ------------------------------------------- role dashboards (stage 2 - stubs)
def _stub(role_name):
    return render_template("dashboard_stub.html", page_title=f"{role_name} Dashboard", role_name=role_name)


@app.route("/participant/dashboard")
@role_required("participant", "judge")
def participant_dashboard():
    return _stub("Participant")


@app.route("/organizer/dashboard")
@role_required("organizer")
def organizer_dashboard():
    return _stub("Organizer")


@app.route("/faculty/dashboard")
@role_required("faculty")
def faculty_dashboard():
    return _stub("Faculty")


@app.route("/admin/dashboard")
@role_required("admin")
def admin_dashboard():
    return _stub("Admin")


if __name__ == "__main__":
    app.run(debug=True)
