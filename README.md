# Nexgile-FactoryIQ Manufacturing Excellence Portal
React (Vite) + Python (Flask) + SQLite

## Run
Terminal 1:  cd backend && pip install -r requirements.txt && python app.py     (http://localhost:5000)
Terminal 2:  cd frontend && npm install && npm run dev                          (http://localhost:5173)

The database file backend/portal.db is created and seeded automatically on first run.
To reset the data: stop the backend, delete backend/portal.db, start it again.

## Show the database in an interview
1. In the app open the "Database" page: connection status, file, size, SQLite version, all tables with row counts, click a table to see rows, run read-only SELECT queries.
2. Terminal:  cd backend && sqlite3 portal.db   then  .tables   SELECT * FROM programs;
3. Python code that opens the connection: backend/app.py -> conn() and init_db()
