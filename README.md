# New Year wishes (Node.js)

## Run on your computer
1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env` and write your own `ADMIN_USERNAME` and `ADMIN_PASSWORD` (8+ characters).
3. Run `npm start`.
4. Students page: http://localhost:3000. Admin page: http://localhost:3000/admin
   (it opens a login page).

Without Supabase settings, wishes are saved in `wishes.json`.

## Put it online
1. Create a Supabase project and run `setup.sql` in the SQL Editor.
2. Push this folder to GitHub.
3. On Render, create a new Web Service from the repository.
   Build command: `npm install`. Start command: `npm start`.
4. Add the environment variables `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.

Never put the password or secret key in GitHub. Use Supabase when online:
free hosting does not keep `wishes.json` after a restart.
