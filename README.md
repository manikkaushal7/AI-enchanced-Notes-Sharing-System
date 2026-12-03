# Notes Sharing

MERN project for sharing notes, PDFs, assignments, images, and quick text updates with user accounts, follow system, direct messages, search, Socket.IO live messaging, and Brevo email integration.

## Features

- Register and login
- Dashboard feed with uploader name and timestamps
- `Simple upload` for title, description, and file upload
- `Quick upload` for title, description, direct text, image, or PDF upload
- User search and follow/unfollow
- File and note search
- Direct messaging between users
- Socket.IO live message delivery and online user list
- Brevo emails on registration and follow events
- Local file storage using Multer, ready to swap later for Cloudinary

## Tech stack

- Frontend: React + Vite
- Backend: Node.js + Express
- Database: MongoDB + Mongoose
- Realtime: Socket.IO
- Emails: Brevo

## Run locally

1. Copy [backend/.env.example](/c:/React%20Work/Notes%20Sharing/backend/.env.example) to `backend/.env`
2. Copy [frontend/.env.example](/c:/React%20Work/Notes%20Sharing/frontend/.env.example) to `frontend/.env`
3. Fill in MongoDB, JWT, and Brevo values
4. Add your admin email to `ADMIN_EMAILS` if you want that account to access the admin portal
5. Install backend dependencies with `npm.cmd install` inside `backend`
6. Install frontend dependencies with `npm.cmd install` inside `frontend`
7. Start backend with `npm.cmd run dev` inside `backend`
8. Start frontend with `npm.cmd run dev` inside `frontend`

## Environment values

Backend:

- `PORT`
- `MONGO_URI`
- `JWT_SECRET`
- `CLIENT_URL`
- `ADMIN_EMAILS`
- `BREVO_API_KEY`
- `BREVO_SENDER_NAME`
- `BREVO_SENDER_EMAIL`

Frontend:

- `VITE_API_URL`
- `VITE_SERVER_URL`

## Important paths

- Backend entry: [backend/src/server.js](/c:/React%20Work/Notes%20Sharing/backend/src/server.js)
- Frontend entry: [frontend/src/main.jsx](/c:/React%20Work/Notes%20Sharing/frontend/src/main.jsx)
- Upload storage: [backend/uploads/files](/c:/React%20Work/Notes%20Sharing/backend/uploads/files)
