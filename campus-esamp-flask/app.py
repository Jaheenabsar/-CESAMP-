"""CESAMP - Complete Flask Application."""
import csv
import io
import re
from datetime import date
from flask import (
    Flask,
    Response,
    abort,
    flash,
    redirect,
    render_template,
    request,
    session,
    url_for,
)

from config import Config
import db
from helpers import (
    dashboard_endpoint,
    format_date,
    generate_reg_number,
    hash_password,
    login_required,
    role_required,
    time_ago,
    verify_password,
)

app = Flask(__name__)
app.config.from_object(Config)
app.teardown_appcontext(db.close_conn)

EVENT_IMGS = [
    "techfest1.jpg",
    "cultural1.jpg",
    "sports1.jpg",
    "seminar1.jpg",
    "workshop1.jpg",
    "conference1.jpg",
    "event1.jpg",
    "event2.jpg",
    "event3.jpg",
    "stage1.jpg",
]
GALLERY = [
    "event1.jpg",
    "event2.jpg",
    "event3.jpg",
    "college1.jpg",
    "college2.jpg",
    "students1.jpg",
    "students2.jpg",
    "conference1.jpg",
    "stage1.jpg",
    "techfest1.jpg",
]
ROLES = {
    "participant": ("🎓", "Participant", "Browse & register for events"),
    "organizer": ("📋", "Organizer", "Create & manage events"),
    "faculty": ("👨‍🏫", "Faculty", "Coordinate & approve events"),
    "judge": ("⚖️", "Judge", "Evaluate competitions"),
}
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
EVENT_TYPES = ["technical", "cultural", "sports", "workshop", "seminar", "hackathon", "other"]


def _slugify(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-") or "event"
    return f"{base}-{date.today().year}"


@app.context_processor
def inject_globals():
    ctx = {
        "SITE_NAME": app.config["SITE_NAME"],
        "time_ago": time_ago,
        "format_date": format_date,
        "now_year": date.today().year,
        "unread_count": 0,
        "notifications": [],
    }
    uid = session.get("user_id")
    if uid:
        ctx["unread_count"] = db.fetch_one(
            "SELECT COUNT(*) AS c FROM notifications WHERE user_id=%s AND is_read=0",
            (uid,),
        )["c"]
        ctx["notifications"] = db.fetch_all(
            "SELECT * FROM notifications WHERE user_id=%s AND is_read=0 "
            "ORDER BY created_at DESC LIMIT 10",
            (uid,),
        )
    return ctx


# ---------------------------------------------------------------- public pages
@app.route("/")
def index():
    if "user_id" in session:
        return redirect(url_for(dashboard_endpoint(session["role"])))
    featured = db.fetch_all(
        "SELECT e.*, ec.name AS cat_name, ec.color AS cat_color FROM events e "
        "LEFT JOIN event_categories ec ON e.category_id=ec.id "
        "WHERE e.status='active' AND e.is_featured=1 LIMIT 6"
    )
    total_events = db.fetch_one("SELECT COUNT(*) AS c FROM events WHERE status='active'")["c"]
    total_participants = db.fetch_one(
        "SELECT COUNT(*) AS c FROM users WHERE role='participant' AND is_approved=1"
    )["c"]
    categories = db.fetch_all("SELECT * FROM event_categories")
    return render_template(
        "index.html",
        page_title="Home",
        featured=featured,
        total_events=total_events,
        total_participants=total_participants,
        categories=categories,
        imgs=EVENT_IMGS[:6],
        gallery=GALLERY * 2,
    )


@app.route("/events")
def events():
    cat = request.args.get("cat", type=int, default=0)
    etype = request.args.get("type", "").strip()
    q = request.args.get("q", "").strip()
    where, args = ["e.status='active'"], []
    if cat:
        where.append("e.category_id=%s")
        args.append(cat)
    if etype:
        where.append("e.event_type=%s")
        args.append(etype)
    if q:
        where.append("(e.title LIKE %s OR e.description LIKE %s OR e.venue LIKE %s)")
        args += [f"%{q}%"] * 3
    rows = db.fetch_all(
        "SELECT e.*, ec.name AS cat_name, ec.color AS cat_color, "
        "(SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.id AND r.status != 'cancelled') AS reg_count "
        "FROM events e LEFT JOIN event_categories ec ON e.category_id=ec.id "
        "WHERE " + " AND ".join(where) + " ORDER BY e.is_featured DESC, e.event_date ASC",
        args,
    )
    return render_template(
        "events.html",
        page_title="Browse Events",
        events=rows,
        categories=db.fetch_all("SELECT * FROM event_categories"),
        imgs=EVENT_IMGS,
        cat_filter=cat,
        type_filter=etype,
        search=q,
        types=EVENT_TYPES[:6],
    )


@app.route("/event/<int:event_id>")
def event_detail(event_id):
    ev = db.fetch_one(
        "SELECT e.*, ec.name AS cat_name, u.full_name AS org_name, "
        "(SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.id AND r.status != 'cancelled') AS reg_count "
        "FROM events e LEFT JOIN event_categories ec ON e.category_id=ec.id "
        "LEFT JOIN users u ON e.organizer_id=u.id WHERE e.id=%s",
        (event_id,),
    )
    if not ev:
        abort(404)
    my_reg = None
    if session.get("user_id"):
        my_reg = db.fetch_one(
            "SELECT * FROM registrations WHERE event_id=%s AND participant_id=%s AND status!='cancelled'",
            (event_id, session["user_id"]),
        )
    feedbacks = db.fetch_all(
        "SELECT f.*, u.full_name FROM feedback f JOIN users u ON f.participant_id=u.id "
        "WHERE f.event_id=%s ORDER BY f.created_at DESC",
        (event_id,),
    )
    return render_template(
        "event_detail.html",
        page_title=ev["title"],
        ev=ev,
        my_reg=my_reg,
        feedbacks=feedbacks,
        img=EVENT_IMGS[event_id % len(EVENT_IMGS)],
    )


@app.route("/event/<int:event_id>/register", methods=["POST"])
@login_required
def register_event(event_id):
    uid = session["user_id"]
    ev = db.fetch_one("SELECT * FROM events WHERE id=%s AND status='active'", (event_id,))
    if not ev:
        flash("Event is not available for registration.", "danger")
        return redirect(url_for("events"))

    existing = db.fetch_one(
        "SELECT * FROM registrations WHERE event_id=%s AND participant_id=%s AND status!='cancelled'",
        (event_id, uid),
    )
    if existing:
        flash("You are already registered for this event.", "warning")
        return redirect(url_for("event_detail", event_id=event_id))

    reg_count = db.fetch_one(
        "SELECT COUNT(*) AS c FROM registrations WHERE event_id=%s AND status!='cancelled'",
        (event_id,),
    )["c"]
    status = "waitlist" if reg_count >= ev["max_participants"] else "approved"
    team_name = request.form.get("team_name", "").strip() or None
    reg_num = generate_reg_number(event_id, uid)
    pay_status = "free" if float(ev["fees"] or 0) == 0 else "paid"
    pay_ref = request.form.get("payment_ref", "").strip() or (f"TXN-{reg_num[-6:]}" if pay_status == "paid" else None)

    reg_id = db.execute(
        "INSERT INTO registrations (event_id, participant_id, team_name, team_leader_id, reg_number, "
        "status, payment_status, payment_amount, payment_ref, entry_pass_generated) "
        "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,1)",
        (event_id, uid, team_name, uid, reg_num, status, pay_status, ev["fees"] or 0, pay_ref),
    )
    if pay_status == "paid":
        db.execute(
            "INSERT INTO payments (registration_id, participant_id, event_id, amount, payment_method, transaction_id, status, paid_at) "
            "VALUES (%s,%s,%s,%s,'upi',%s,'completed',NOW())",
            (reg_id, uid, event_id, ev["fees"], pay_ref),
        )
    db.add_notification(
        uid,
        "Event Registration Confirmed" if status == "approved" else "Added to Waitlist",
        f"Registration {reg_num} for {ev['title']} ({status}).",
        "success" if status == "approved" else "warning",
    )
    flash(f"Registered successfully! Entry pass {reg_num} issued.", "success")
    return redirect(url_for("entry_pass", reg_id=reg_id))


@app.route("/registration/<int:reg_id>/cancel", methods=["POST"])
@login_required
def cancel_registration(reg_id):
    reg = db.fetch_one("SELECT * FROM registrations WHERE id=%s", (reg_id,))
    if not reg or reg["participant_id"] != session["user_id"]:
        abort(403)
    db.execute("UPDATE registrations SET status='cancelled' WHERE id=%s", (reg_id,))
    flash("Registration cancelled.", "info")
    return redirect(url_for("participant_dashboard"))


@app.route("/pass/<int:reg_id>")
@login_required
def entry_pass(reg_id):
    reg = db.fetch_one(
        "SELECT r.*, e.title, e.venue, e.event_date, e.event_time, e.organizer_id, "
        "u.full_name, u.email, u.department "
        "FROM registrations r JOIN events e ON r.event_id=e.id "
        "JOIN users u ON r.participant_id=u.id WHERE r.id=%s",
        (reg_id,),
    )
    if not reg:
        abort(404)
    if reg["participant_id"] != session["user_id"] and session["role"] not in ("admin", "organizer", "faculty"):
        abort(403)
    return render_template("entry_pass.html", page_title="Entry Pass", reg=reg)


@app.route("/event/<int:event_id>/feedback", methods=["POST"])
@login_required
def submit_feedback(event_id):
    rating = request.form.get("rating", type=int, default=5)
    comments = request.form.get("comments", "").strip()
    rating = max(1, min(5, rating))
    if not comments:
        flash("Please enter your feedback comments.", "warning")
        return redirect(url_for("event_detail", event_id=event_id))
    db.execute(
        "INSERT INTO feedback (event_id, participant_id, rating, comments) VALUES (%s,%s,%s,%s)",
        (event_id, session["user_id"], rating, comments),
    )
    flash("Thank you for your feedback!", "success")
    return redirect(url_for("event_detail", event_id=event_id))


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
            session.update(
                user_id=user["id"],
                full_name=user["full_name"],
                email=user["email"],
                role=user["role"],
                profile_pic=user.get("profile_pic"),
            )
            db.add_notification(
                user["id"],
                "Login Successful",
                f"Welcome back, {user['full_name']}!",
                "success",
            )
            return redirect(url_for(dashboard_endpoint(user["role"])))
    return render_template(
        "login.html",
        page_title="Login",
        error=error,
        success=success,
        f=request.form,
        demos=[
            ("admin@college.edu", "Admin"),
            ("faculty@college.edu", "Faculty"),
            ("organizer@college.edu", "Organizer"),
            ("participant@college.edu", "Participant"),
        ],
    )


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
                (name, email, hash_password(pw), role, f.get("department", ""), f.get("phone", ""), approved),
            )
            if approved:
                success = "Account created! You can now login."
            else:
                success = "Account created! Please wait for admin approval before logging in."
                admin = db.fetch_one("SELECT id FROM users WHERE role='admin' LIMIT 1")
                if admin:
                    db.add_notification(
                        admin["id"],
                        "New User Registration",
                        f"{name} registered as {role} and needs approval.",
                        "info",
                    )
    return render_template(
        "register.html",
        page_title="Register",
        error=error,
        success=success,
        f=f,
        roles=ROLES,
        sel_role=f.get("role") or request.args.get("role", "participant"),
        departments=[
            "Computer Science",
            "Electronics",
            "Mechanical",
            "Civil",
            "Electrical",
            "Information Technology",
            "Business Administration",
            "Arts & Humanities",
            "Other",
        ],
    )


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
    rows = db.fetch_all(
        "SELECT * FROM notifications WHERE user_id=%s ORDER BY created_at DESC LIMIT 50",
        (uid,),
    )
    return render_template(
        "notifications.html",
        page_title="Notifications",
        items=rows,
        icons={
            "success": "fa-check-circle",
            "info": "fa-info-circle",
            "warning": "fa-exclamation-triangle",
            "error": "fa-times-circle",
        },
        colors={
            "success": "var(--success)",
            "info": "var(--info)",
            "warning": "var(--warning)",
            "error": "var(--danger)",
        },
    )


@app.route("/mark_read")
@login_required
def mark_read():
    db.execute("UPDATE notifications SET is_read=1 WHERE user_id=%s", (session["user_id"],))
    return redirect(url_for("notifications"))


# -------------------------------------------------------- participant dashboard
@app.route("/participant/dashboard")
@role_required("participant", "judge")
def participant_dashboard():
    uid = session["user_id"]
    registrations = db.fetch_all(
        "SELECT r.*, e.title, e.event_date, e.venue, e.fees FROM registrations r "
        "JOIN events e ON r.event_id=e.id WHERE r.participant_id=%s ORDER BY r.registered_at DESC",
        (uid,),
    )
    results = db.fetch_all(
        "SELECT res.*, e.title FROM results res JOIN events e ON res.event_id=e.id "
        "WHERE res.participant_id=%s ORDER BY res.created_at DESC",
        (uid,),
    )
    announcements = db.fetch_all(
        "SELECT a.*, e.title AS event_title FROM announcements a "
        "LEFT JOIN events e ON a.event_id=e.id "
        "WHERE a.is_active=1 AND a.target_role IN ('all','participant') ORDER BY a.created_at DESC LIMIT 10"
    )
    return render_template(
        "participant_dashboard.html",
        page_title="Participant Dashboard",
        registrations=registrations,
        results=results,
        announcements=announcements,
    )


# ---------------------------------------------------------- organizer dashboard
@app.route("/organizer/dashboard")
@role_required("organizer", "admin")
def organizer_dashboard():
    uid = session["user_id"]
    my_events = db.fetch_all(
        "SELECT e.*, ec.name AS cat_name, "
        "(SELECT COUNT(*) FROM registrations r WHERE r.event_id=e.id AND r.status!='cancelled') AS reg_count "
        "FROM events e LEFT JOIN event_categories ec ON e.category_id=ec.id "
        "WHERE e.organizer_id=%s ORDER BY e.created_at DESC",
        (uid,),
    )
    registrations = db.fetch_all(
        "SELECT r.*, e.title AS event_title, u.full_name, u.email "
        "FROM registrations r JOIN events e ON r.event_id=e.id JOIN users u ON r.participant_id=u.id "
        "WHERE e.organizer_id=%s ORDER BY r.registered_at DESC",
        (uid,),
    )
    categories = db.fetch_all("SELECT * FROM event_categories")
    return render_template(
        "organizer_dashboard.html",
        page_title="Organizer Dashboard",
        my_events=my_events,
        registrations=registrations,
        categories=categories,
        types=EVENT_TYPES,
    )


@app.route("/organizer/events/create", methods=["POST"])
@role_required("organizer", "admin")
def organizer_create_event():
    title = request.form.get("title", "").strip()
    event_date = request.form.get("event_date", "").strip()
    if not title or not event_date:
        flash("Event title and date are required.", "danger")
        return redirect(url_for("organizer_dashboard"))
    slug = f"{_slugify(title)}-{session['user_id']}-{date.today().strftime('%m%d')}"
    status = "active" if session["role"] == "admin" else "pending"
    db.execute(
        "INSERT INTO events (title, slug, description, category_id, event_type, organizer_id, venue, "
        "event_date, event_time, max_participants, fees, rules, prizes, status) "
        "VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
        (
            title,
            slug,
            request.form.get("description", "").strip(),
            request.form.get("category_id", type=int) or None,
            request.form.get("event_type", "technical"),
            session["user_id"],
            request.form.get("venue", "").strip(),
            event_date,
            request.form.get("event_time", "09:00:00"),
            request.form.get("max_participants", type=int, default=100),
            request.form.get("fees", type=float, default=0.0),
            request.form.get("rules", "").strip(),
            request.form.get("prizes", "").strip(),
            status,
        ),
    )
    flash("Event submitted for faculty approval." if status == "pending" else "Event published!", "success")
    return redirect(url_for("organizer_dashboard"))


@app.route("/organizer/registrations/<int:reg_id>/status", methods=["POST"])
@role_required("organizer", "admin")
def update_registration_status(reg_id):
    new_status = request.form.get("status", "approved")
    if new_status not in ("approved", "rejected", "waitlist"):
        abort(400)
    reg = db.fetch_one(
        "SELECT r.*, e.organizer_id, e.title FROM registrations r JOIN events e ON r.event_id=e.id WHERE r.id=%s",
        (reg_id,),
    )
    if not reg:
        abort(404)
    if reg["organizer_id"] != session["user_id"] and session["role"] != "admin":
        abort(403)
    db.execute("UPDATE registrations SET status=%s WHERE id=%s", (new_status, reg_id))
    db.add_notification(
        reg["participant_id"],
        "Registration Updated",
        f"Your registration for {reg['title']} is now {new_status}.",
        "info",
    )
    flash("Registration status updated.", "success")
    return redirect(url_for("organizer_dashboard"))


@app.route("/organizer/attendance", methods=["POST"])
@role_required("organizer", "admin")
def mark_attendance():
    reg_id = request.form.get("registration_id", type=int)
    reg = db.fetch_one("SELECT * FROM registrations WHERE id=%s", (reg_id,))
    if not reg:
        flash("Registration not found.", "danger")
        return redirect(url_for("organizer_dashboard"))
    existing = db.fetch_one("SELECT id FROM attendance WHERE registration_id=%s", (reg_id,))
    if not existing:
        db.execute(
            "INSERT INTO attendance (event_id, participant_id, registration_id, marked_by, method) "
            "VALUES (%s,%s,%s,%s,'manual')",
            (reg["event_id"], reg["participant_id"], reg_id, session["user_id"]),
        )
        flash("Attendance checked in.", "success")
    else:
        flash("Participant already checked in.", "info")
    return redirect(url_for("organizer_dashboard"))


@app.route("/organizer/results", methods=["POST"])
@role_required("organizer", "judge", "admin")
def record_result():
    reg_id = request.form.get("registration_id", type=int)
    rank = request.form.get("rank", type=int, default=1)
    score = request.form.get("score", type=float, default=0.0)
    remarks = request.form.get("remarks", "").strip()
    reg = db.fetch_one("SELECT * FROM registrations WHERE id=%s", (reg_id,))
    if not reg:
        flash("Registration not found.", "danger")
        return redirect(url_for(dashboard_endpoint(session["role"])))
    db.execute(
        "INSERT INTO results (event_id, participant_id, registration_id, `rank`, score, remarks, added_by) "
        "VALUES (%s,%s,%s,%s,%s,%s,%s)",
        (reg["event_id"], reg["participant_id"], reg_id, rank, score, remarks, session["user_id"]),
    )
    db.add_notification(
        reg["participant_id"],
        "Result Published",
        f"You scored {score} (Rank #{rank}).",
        "success",
    )
    flash("Result saved.", "success")
    return redirect(url_for(dashboard_endpoint(session["role"])))


@app.route("/organizer/events/<int:event_id>/export.csv")
@role_required("organizer", "admin")
def export_event_csv(event_id):
    ev = db.fetch_one("SELECT * FROM events WHERE id=%s", (event_id,))
    if not ev:
        abort(404)
    if ev["organizer_id"] != session["user_id"] and session["role"] != "admin":
        abort(403)
    rows = db.fetch_all(
        "SELECT r.reg_number, u.full_name, u.email, u.department, r.team_name, r.status, r.payment_status "
        "FROM registrations r JOIN users u ON r.participant_id=u.id WHERE r.event_id=%s",
        (event_id,),
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Reg Number", "Full Name", "Email", "Department", "Team", "Status", "Payment"])
    for row in rows:
        writer.writerow([
            row["reg_number"],
            row["full_name"],
            row["email"],
            row["department"] or "",
            row["team_name"] or "",
            row["status"],
            row["payment_status"],
        ])
    return Response(
        buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": f"attachment; filename=event-{event_id}-roster.csv"},
    )


# ------------------------------------------------------------ faculty dashboard
@app.route("/faculty/dashboard")
@role_required("faculty", "admin")
def faculty_dashboard():
    events_list = db.fetch_all(
        "SELECT e.*, u.full_name AS org_name, ec.name AS cat_name "
        "FROM events e LEFT JOIN users u ON e.organizer_id=u.id "
        "LEFT JOIN event_categories ec ON e.category_id=ec.id "
        "ORDER BY FIELD(e.status,'pending','active','approved','completed','cancelled'), e.event_date ASC"
    )
    judges = db.fetch_all("SELECT id, full_name, department FROM users WHERE role='judge' AND is_approved=1")
    return render_template(
        "faculty_dashboard.html",
        page_title="Faculty Dashboard",
        events=events_list,
        judges=judges,
    )


@app.route("/faculty/events/<int:event_id>/review", methods=["POST"])
@role_required("faculty", "admin")
def faculty_review_event(event_id):
    decision = request.form.get("status", "active")
    if decision not in ("active", "cancelled", "completed"):
        abort(400)
    ev = db.fetch_one("SELECT * FROM events WHERE id=%s", (event_id,))
    if not ev:
        abort(404)
    db.execute("UPDATE events SET status=%s, faculty_id=%s WHERE id=%s", (decision, session["user_id"], event_id))
    if ev["organizer_id"]:
        db.add_notification(
            ev["organizer_id"],
            "Event Review Update",
            f"Your event '{ev['title']}' was marked {decision}.",
            "success" if decision == "active" else "warning",
        )
    flash(f"Event status updated to {decision}.", "success")
    return redirect(url_for("faculty_dashboard"))


@app.route("/faculty/events/<int:event_id>/assign-judge", methods=["POST"])
@role_required("faculty", "admin")
def assign_judge(event_id):
    judge_id = request.form.get("judge_id", type=int)
    if judge_id:
        db.execute("INSERT INTO event_judges (event_id, judge_id) VALUES (%s,%s)", (event_id, judge_id))
        db.add_notification(judge_id, "Judge Assignment", f"You have been assigned to evaluate event #{event_id}.", "info")
        flash("Judge assigned.", "success")
    return redirect(url_for("faculty_dashboard"))


@app.route("/faculty/announcements", methods=["POST"])
@role_required("faculty", "admin")
def post_announcement():
    title = request.form.get("title", "").strip()
    message = request.form.get("message", "").strip()
    target = request.form.get("target_role", "all")
    if title and message:
        db.execute(
            "INSERT INTO announcements (title, message, posted_by, target_role) VALUES (%s,%s,%s,%s)",
            (title, message, session["user_id"], target),
        )
        flash("Announcement posted.", "success")
    return redirect(url_for("faculty_dashboard"))


# -------------------------------------------------------------- judge dashboard
@app.route("/judge/dashboard")
@role_required("judge", "admin")
def judge_dashboard():
    assigned = db.fetch_all(
        "SELECT e.* FROM events e JOIN event_judges ej ON e.id=ej.event_id WHERE ej.judge_id=%s",
        (session["user_id"],),
    )
    regs = db.fetch_all(
        "SELECT r.id, r.reg_number, e.title, u.full_name FROM registrations r "
        "JOIN events e ON r.event_id=e.id JOIN users u ON r.participant_id=u.id "
        "JOIN event_judges ej ON e.id=ej.event_id WHERE ej.judge_id=%s AND r.status='approved'",
        (session["user_id"],),
    )
    return render_template("judge_dashboard.html", page_title="Judge Dashboard", assigned=assigned, regs=regs)


# -------------------------------------------------------------- admin dashboard
@app.route("/admin/dashboard")
@role_required("admin")
def admin_dashboard():
    users = db.fetch_all("SELECT id, full_name, email, role, department, is_approved, is_active, created_at FROM users ORDER BY created_at DESC")
    events_list = db.fetch_all(
        "SELECT e.*, ec.name AS cat_name FROM events e LEFT JOIN event_categories ec ON e.category_id=ec.id ORDER BY e.created_at DESC"
    )
    categories = db.fetch_all("SELECT * FROM event_categories")
    stats = {
        "users": len(users),
        "pending_users": sum(1 for u in users if not u["is_approved"]),
        "events": len(events_list),
        "registrations": db.fetch_one("SELECT COUNT(*) AS c FROM registrations WHERE status!='cancelled'")["c"],
    }
    return render_template(
        "admin_dashboard.html",
        page_title="Admin Dashboard",
        users=users,
        events=events_list,
        categories=categories,
        stats=stats,
    )


@app.route("/admin/users/<int:user_id>/approve", methods=["POST"])
@role_required("admin")
def admin_approve_user(user_id):
    db.execute("UPDATE users SET is_approved=1 WHERE id=%s", (user_id,))
    db.add_notification(user_id, "Account Approved", "Your account has been approved by Admin.", "success")
    flash("User approved.", "success")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/users/<int:user_id>/toggle", methods=["POST"])
@role_required("admin")
def admin_toggle_user(user_id):
    if user_id == session["user_id"]:
        flash("You cannot deactivate your own admin account.", "warning")
        return redirect(url_for("admin_dashboard"))
    db.execute("UPDATE users SET is_active = 1 - is_active WHERE id=%s", (user_id,))
    flash("User status updated.", "info")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/events/<int:event_id>/feature", methods=["POST"])
@role_required("admin")
def admin_toggle_feature(event_id):
    db.execute("UPDATE events SET is_featured = 1 - is_featured WHERE id=%s", (event_id,))
    flash("Featured status toggled.", "info")
    return redirect(url_for("admin_dashboard"))


@app.route("/admin/categories/create", methods=["POST"])
@role_required("admin")
def admin_create_category():
    name = request.form.get("name", "").strip()
    color = request.form.get("color", "#6c63ff").strip()
    icon = request.form.get("icon", "fa-calendar").strip()
    if name:
        db.execute(
            "INSERT INTO event_categories (name, icon, color, description) VALUES (%s,%s,%s,%s)",
            (name, icon, color, request.form.get("description", "").strip()),
        )
        flash("Category added.", "success")
    return redirect(url_for("admin_dashboard"))


if __name__ == "__main__":
    app.run(debug=True)
