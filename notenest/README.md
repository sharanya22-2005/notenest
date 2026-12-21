# NoteNest

A live-updating note-taking app built for AI-Assisted Software Development Lab (Program 08).

## How to Run Locally (PowerShell)

### 1. Start the Backend (Terminal 1)
```powershell
cd server
npm install
npm start
```
Server runs at `http://localhost:5000`.

### 2. Start the Frontend (Terminal 2)
```powershell
cd client
npm install
npm run dev
```
Open the Vite URL (usually `http://localhost:5173`) in two browser tabs to test live sync.

## Features
- **Express Notes API:** `POST /notes`, `GET /notes`, `PUT /notes/:id`, `DELETE /notes/:id` with validation.
- **React UI:** Masonry-style card grid, colour cards, pin-to-top sorting, clickable tag chips, live search bar, and pop-up modal form.
- **Live Sync:** Server-Sent Events (`/events`) broadcast create, update, and delete events to all open tabs.
- **Markdown Preview:** Edit/Preview switch using `marked` + `DOMPurify` to strip unsafe HTML/XSS.
- **Export:** Download all notes as `.md` or print/save as PDF.
