# MusicPlayer

Full-stack music player with Angular (frontend), Node/Express (backend), and MySQL (database).

## Features
- Email/password auth with JWT
- Upload songs
- Search songs
- Stream songs
- Create and manage playlists
- YouTube search integration (embedded playback for search results)

## Quick start (Docker)
1. Install Docker Desktop.
2. Add YouTube API key in a `.env` file in project root:
   - `YOUTUBE_API_KEY=...`
3. From this folder:
   - `docker compose up --build`
4. Frontend: http://localhost:4200
5. Backend: http://localhost:3000

## Local development
- Backend: `cd backend && npm install && npm run dev`
- Frontend: `cd frontend && npm install && npm start`

## Environment
Copy `backend/.env.example` to `backend/.env` and adjust if needed.
