import { useEffect, useMemo, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import './App.css';

const API_URL = 'http://localhost:5000';

const COLOURS = [
  { name: 'White', value: '#ffffff' },
  { name: 'Amber', value: '#fef3c7' },
  { name: 'Blue', value: '#dbeafe' },
  { name: 'Green', value: '#dcfce7' },
  { name: 'Pink', value: '#fce7f3' },
  { name: 'Purple', value: '#ede9fe' }
];

// Safe Markdown renderer (Step 4 safety check: blocks unsafe HTML/XSS)
function renderSafeMarkdown(text) {
  const rawHtml = marked.parse(text || '', { breaks: true });
  return DOMPurify.sanitize(rawHtml);
}

const emptyForm = {
  title: '',
  content: '',
  tagsInput: '',
  colour: '#ffffff',
  pinned: false
};

export default function App() {
  const [notes, setNotes] = useState([]);
  const [search, setSearch] = useState('');
  const [activeTag, setActiveTag] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [previewMode, setPreviewMode] = useState(false);
  const [error, setError] = useState('');
  const [liveStatus, setLiveStatus] = useState('Connecting...');

  // Initial load + Step 3 Live Sync via SSE
  useEffect(() => {
    fetch(`${API_URL}/notes`)
      .then((res) => res.json())
      .then((data) => setNotes(data))
      .catch(() => setError('Could not connect to NoteNest server.'));

    const source = new EventSource(`${API_URL}/events`);

    source.addEventListener('connected', () => setLiveStatus('Live Sync On'));

    source.addEventListener('create', (e) => {
      const created = JSON.parse(e.data);
      setNotes((prev) => {
        if (prev.some((n) => n.id === created.id)) return prev;
        return sortNotes([created, ...prev]);
      });
    });

    source.addEventListener('update', (e) => {
      const updated = JSON.parse(e.data);
      setNotes((prev) => sortNotes(prev.map((n) => (n.id === updated.id ? updated : n))));
    });

    source.addEventListener('delete', (e) => {
      const { id } = JSON.parse(e.data);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    });

    source.onerror = () => setLiveStatus('Reconnecting...');

    return () => source.close();
  }, []);

  function sortNotes(list) {
    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return b.pinned - a.pinned;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }

  // Unique tags for tag chips
  const allTags = useMemo(() => {
    const set = new Set();
    notes.forEach((n) => (n.tags || []).forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [notes]);

  // Filtered notes by search + tag
  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((note) => {
      const matchesTag = !activeTag || (note.tags || []).includes(activeTag);
      const matchesSearch =
        !q ||
        note.title.toLowerCase().includes(q) ||
        note.content.toLowerCase().includes(q) ||
        (note.tags || []).some((t) => t.toLowerCase().includes(q));
      return matchesTag && matchesSearch;
    });
  }, [notes, search, activeTag]);

  function openNewModal() {
    setEditingId(null);
    setForm(emptyForm);
    setPreviewMode(false);
    setError('');
    setModalOpen(true);
  }

  function openEditModal(note) {
    setEditingId(note.id);
    setForm({
      title: note.title,
      content: note.content,
      tagsInput: (note.tags || []).join(', '),
      colour: note.colour || '#ffffff',
      pinned: Boolean(note.pinned)
    });
    setPreviewMode(false);
    setError('');
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');

    const payload = {
      title: form.title,
      content: form.content,
      tags: form.tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      colour: form.colour,
      pinned: form.pinned
    };

    const url = editingId ? `${API_URL}/notes/${editingId}` : `${API_URL}/notes`;
    const method = editingId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to save note.');
      return;
    }

    setModalOpen(false);
  }

  async function togglePin(note) {
    await fetch(`${API_URL}/notes/${note.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinned: !note.pinned })
    });
  }

  async function handleDelete(id) {
    await fetch(`${API_URL}/notes/${id}`, { method: 'DELETE' });
  }

  // Step 5: Export all notes as .md file
  function exportMarkdown() {
    const mdContent = notes
      .map((n) => {
        const tagLine = n.tags?.length ? `Tags: ${n.tags.map((t) => `#${t}`).join(' ')}` : '';
        const pinLine = n.pinned ? '📌 Pinned' : '';
        return `# ${n.title}\n${[pinLine, tagLine, new Date(n.createdAt).toLocaleString()]
          .filter(Boolean)
          .join(' | ')}\n\n${n.content}\n`;
      })
      .join('\n---\n\n');

    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'notenest-export.md';
    a.click();
    URL.revokeObjectURL(url);
  }

  // Step 5: Export as PDF using clean browser print view
  function exportPdf() {
    window.print();
  }

  return (
    <div className="app">
      <header className="topbar no-print">
        <div className="brand">
          <h1>NoteNest</h1>
          <span className={`status ${liveStatus === 'Live Sync On' ? 'on' : ''}`}>
            ● {liveStatus}
          </span>
        </div>

        <div className="actions">
          <button className="btn secondary" onClick={exportMarkdown}>
            Export .md
          </button>
          <button className="btn secondary" onClick={exportPdf}>
            Export PDF
          </button>
          <button className="btn primary" onClick={openNewModal}>
            + New Note
          </button>
        </div>
      </header>

      <section className="controls no-print">
        <input
          className="search-input"
          type="text"
          placeholder="Search notes by title, content, or tag..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="tag-bar">
          <button
            className={`chip ${activeTag === '' ? 'active' : ''}`}
            onClick={() => setActiveTag('')}
          >
            All
          </button>
          {allTags.map((tag) => (
            <button
              key={tag}
              className={`chip ${activeTag === tag ? 'active' : ''}`}
              onClick={() => setActiveTag(tag === activeTag ? '' : tag)}
            >
              #{tag}
            </button>
          ))}
        </div>
      </section>

      <main className="grid">
        {filteredNotes.length === 0 ? (
          <p className="empty">No notes found. Click “+ New Note” to add one.</p>
        ) : (
          filteredNotes.map((note) => (
            <article
              key={note.id}
              className="card"
              style={{ backgroundColor: note.colour || '#ffffff' }}
            >
              <div className="card-head">
                <h3>{note.title}</h3>
                <button
                  className={`pin-btn no-print ${note.pinned ? 'pinned' : ''}`}
                  onClick={() => togglePin(note)}
                  title={note.pinned ? 'Unpin note' : 'Pin to top'}
                >
                  {note.pinned ? 'Pinned' : 'Pin'}
                </button>
              </div>

              <div
                className="card-content"
                dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(note.content) }}
              />

              {note.tags?.length > 0 && (
                <div className="card-tags">
                  {note.tags.map((tag) => (
                    <span key={tag} className="mini-tag" onClick={() => setActiveTag(tag)}>
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="card-foot">
                <small>{new Date(note.createdAt).toLocaleDateString()}</small>
                <div className="card-actions no-print">
                  <button onClick={() => openEditModal(note)}>Edit</button>
                  <button className="danger" onClick={() => handleDelete(note.id)}>
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </main>

      {modalOpen && (
        <div className="modal-backdrop no-print" onClick={() => setModalOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{editingId ? 'Edit Note' : 'New Note'}</h2>
            {error && <p className="error">{error}</p>}

            <form onSubmit={handleSave}>
              <input
                type="text"
                placeholder="Note title *"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />

              <div className="editor-tabs">
                <button
                  type="button"
                  className={!previewMode ? 'active' : ''}
                  onClick={() => setPreviewMode(false)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={previewMode ? 'active' : ''}
                  onClick={() => setPreviewMode(true)}
                >
                  Preview
                </button>
              </div>

              {previewMode ? (
                <div
                  className="preview-box"
                  dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(form.content) }}
                />
              ) : (
                <textarea
                  rows="6"
                  placeholder="Write in Markdown (e.g., # Groceries, - milk)..."
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                />
              )}

              <input
                type="text"
                placeholder="Tags (comma separated, e.g., work, urgent)"
                value={form.tagsInput}
                onChange={(e) => setForm({ ...form, tagsInput: e.target.value })}
              />

              <div className="colour-row">
                <span>Colour:</span>
                {COLOURS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`swatch ${form.colour === c.value ? 'selected' : ''}`}
                    style={{ backgroundColor: c.value }}
                    title={c.name}
                    onClick={() => setForm({ ...form, colour: c.value })}
                  />
                ))}
              </div>

              <label className="pin-check">
                <input
                  type="checkbox"
                  checked={form.pinned}
                  onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
                />
                Pin to top
              </label>

              <div className="modal-actions">
                <button type="button" className="btn secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn primary">
                  {editingId ? 'Save Changes' : 'Create Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
