const express = require('express');
const cors = require('cors');
const crypto = require('crypto');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// In-memory notes store with 2 starter notes
let notes = [
  {
    id: crypto.randomUUID(),
    title: 'Welcome to NoteNest',
    content: '# Daily Routine\n- Morning brisk walk\n- Jump-rope skipping\n- Practice 3 DSA problems',
    tags: ['routine', 'personal'],
    colour: '#fef3c7',
    pinned: true,
    createdAt: new Date().toISOString()
  },
  {
    id: crypto.randomUUID(),
    title: 'Markdown Guide',
    content: 'Use **bold**, *italic*, `# Heading`, or `- bullet`.\n\nTry clicking **Preview**!',
    tags: ['guide'],
    colour: '#dbeafe',
    pinned: false,
    createdAt: new Date().toISOString()
  }
];

// Connected SSE clients for Live Sync (Step 3)
let clients = [];

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  clients.forEach((client) => client.res.write(payload));
}

// Helper to sort pinned notes first, then newest
function getSortedNotes() {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return b.pinned - a.pinned;
    return new Date(b.createdAt) - new Date(a.createdAt);
  });
}

// Step 3: Live Sync stream endpoint
app.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const clientId = crypto.randomUUID();
  const newClient = { id: clientId, res };
  clients.push(newClient);

  res.write(`event: connected\ndata: ${JSON.stringify({ clientId })}\n\n`);

  req.on('close', () => {
    clients = clients.filter((c) => c.id !== clientId);
  });
});

// Step 1: GET /notes — Read all notes
app.get('/notes', (req, res) => {
  res.json(getSortedNotes());
});

// Step 1: POST /notes — Create a note
app.post('/notes', (req, res) => {
  const { title, content = '', tags = [], colour = '#ffffff', pinned = false } = req.body;

  // Reviewer edge case: POST with no title
  if (!title || typeof title !== 'string' || title.trim() === '') {
    return res.status(400).json({ error: 'Title is required and cannot be empty.' });
  }

  const newNote = {
    id: crypto.randomUUID(),
    title: title.trim(),
    content: String(content),
    tags: Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean)
      : [],
    colour: typeof colour === 'string' ? colour : '#ffffff',
    pinned: Boolean(pinned),
    createdAt: new Date().toISOString()
  };

  notes.unshift(newNote);
  broadcast('create', newNote);
  res.status(201).json(newNote);
});

// Step 1: PUT /notes/:id — Update a note
app.put('/notes/:id', (req, res) => {
  const { id } = req.params;
  const index = notes.findIndex((n) => n.id === id);

  // Reviewer edge case: PUT with an id that does not exist
  if (index === -1) {
    return res.status(404).json({ error: `Note with id "${id}" not found.` });
  }

  const { title, content, tags, colour, pinned } = req.body;

  if (title !== undefined && (typeof title !== 'string' || title.trim() === '')) {
    return res.status(400).json({ error: 'Title cannot be empty.' });
  }

  const updatedNote = {
    ...notes[index],
    title: title !== undefined ? title.trim() : notes[index].title,
    content: content !== undefined ? String(content) : notes[index].content,
    tags:
      tags !== undefined
        ? Array.isArray(tags)
          ? tags.map((t) => String(t).trim()).filter(Boolean)
          : []
        : notes[index].tags,
    colour: colour !== undefined ? String(colour) : notes[index].colour,
    pinned: pinned !== undefined ? Boolean(pinned) : notes[index].pinned
  };

  notes[index] = updatedNote;
  broadcast('update', updatedNote);
  res.json(updatedNote);
});

// Step 1: DELETE /notes/:id — Delete a note
app.delete('/notes/:id', (req, res) => {
  const { id } = req.params;
  const index = notes.findIndex((n) => n.id === id);

  // Reviewer edge case: DELETE same note twice or invalid id
  if (index === -1) {
    return res.status(404).json({ error: `Note with id "${id}" not found.` });
  }

  const [deleted] = notes.splice(index, 1);
  broadcast('delete', { id: deleted.id });
  res.json({ message: 'Note deleted', id: deleted.id });
});

app.listen(PORT, () => {
  console.log(`NoteNest API running at http://localhost:${PORT}`);
});
