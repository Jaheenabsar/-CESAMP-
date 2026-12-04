# Campus ESAMP - Flask version

Python/Flask port of the PHP project. Same database (`database.sql`), same CSS/design, same demo accounts.

## Run locally
```bash
python -m venv venv && source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
mysql -u root -p < database.sql                       # or import in phpMyAdmin
cp .env.example .env                                  # edit DB_USER / DB_PASS (and load it, or set env vars)
python app.py                                         # http://127.0.0.1:5000
```
Set env vars instead of `.env` if you prefer: `DB_HOST DB_PORT DB_USER DB_PASS DB_NAME SECRET_KEY`.

## Demo logins (password: `password`)
admin@college.edu, faculty@college.edu, organizer@college.edu, participant@college.edu

## Ported so far (tested)
Home, Browse/filter events, Event detail (view), Login (role redirect), Register (approval rules),
Logout, Notifications (+ mark read), navbar bell, bcrypt-compatible with the PHP password hashes.

## Next stages (still PHP only)
Event registration + entry pass, participant pages, organizer, faculty and admin panels,
certificates, payments, reports/CSV, uploads (`helpers.upload_file` is ready).

## Deploy
- **PythonAnywhere (free, has MySQL):** upload folder, create MySQL DB, import `database.sql`,
  set env vars in the WSGI file, point WSGI to `app:app`.
- **Render / Railway:** `Procfile` is included (`gunicorn app:app`); add a MySQL service and set the env vars.
- Always set a strong `SECRET_KEY` and change the demo passwords.
