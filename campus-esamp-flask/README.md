# CESAMP - Python / Flask

Full-stack College Event Management System built with **Python, Flask, Jinja2, and MySQL**.

## Features
- **Public Portal**: Featured events, category browsing, search & type filters, event detail pages, campus gallery.
- **Role-Based Auth**: Participant, Organizer, Faculty, Judge, and Admin roles with `bcrypt` password hashing (PHP `$2y$` compatible) and admin approval gating for staff/organizers.
- **Event Registration & Digital Entry Pass**: Team/solo registration, capacity & waitlist handling, payment tracking, and printable Entry Pass.
- **Role Dashboards**:
  - **Participant**: My registrations, entry passes, results, announcements, and event feedback.
  - **Organizer**: Create events, approve/reject participant registrations, mark attendance, record scores, export CSV rosters.
  - **Faculty**: Review & approve/cancel pending events, assign judges, publish announcements.
  - **Judge**: Score assigned competitions.
  - **Admin**: Approve pending accounts, activate/deactivate users, feature events, manage categories.
- **Notifications**: Real-time navbar bell badge and mark-all-read flow.

## Run Locally
```bash
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
mysql -u root -p < database.sql # Create campus_db and seed demo data
cp .env.example .env            # Configure SECRET_KEY and MySQL credentials
python app.py                   # http://127.0.0.1:5000
```

## Demo Accounts (Password: `password`)
- `admin@college.edu` (Admin)
- `faculty@college.edu` (Faculty)
- `organizer@college.edu` (Organizer)
- `participant@college.edu` (Participant)

## Publish to GitHub
```bash
git init
git add .
git commit -m "Initial commit: CESAMP Flask application"
git branch -M main
git remote add origin https://github.com/<your-username>/cesamp.git
git push -u origin main
```
