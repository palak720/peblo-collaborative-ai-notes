import { useEffect, useRef, useState } from "react";
import { api, API_URL } from "./api";

const emptyDraft = {
  title: "",
  content: "",
  category: "",
  tags: []
};

function parseTags(value) {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function formatDate(value) {
  return new Date(value).toLocaleString();
}

export default function App() {
  const initialAiMode = window.localStorage.getItem("ai-mode") || "auto";
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [notes, setNotes] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [filters, setFilters] = useState({ search: "", tag: "", sort: "recent", archived: "false" });
  const [insights, setInsights] = useState(null);
  const [sharedNote, setSharedNote] = useState(null);
  const [error, setError] = useState("");
  const [aiMessage, setAiMessage] = useState("");
  const [aiMode, setAiMode] = useState(initialAiMode);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const saveTimerRef = useRef(null);

  const selectedNote = notes.find((note) => note.note_id === selectedId) || null;

  useEffect(() => {
    const shareId = window.location.pathname.startsWith("/shared/")
      ? window.location.pathname.split("/shared/")[1]
      : null;

    if (shareId) {
      api.getSharedNote(shareId)
        .then((data) => setSharedNote(data.note))
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
      return;
    }

    api.getSession()
      .then((data) => {
        setUser(data.user);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    window.localStorage.setItem("ai-mode", aiMode);
  }, [aiMode]);

  useEffect(() => {
    if (!user) return;

    loadNotes();
    loadInsights();
  }, [user, filters.search, filters.tag, filters.sort, filters.archived]);

  useEffect(() => {
    if (!selectedNote) {
      setDraft(emptyDraft);
      return;
    }

    setDraft({
      title: selectedNote.title,
      content: selectedNote.content,
      category: selectedNote.category,
      tags: selectedNote.tags
    });
  }, [selectedId, selectedNote?.updated_at]);

  async function loadNotes() {
    const data = await api.getNotes(filters);
    setNotes(data.notes);
    if (!selectedId && data.notes[0]) {
      setSelectedId(data.notes[0].note_id);
    }
    if (selectedId && !data.notes.some((note) => note.note_id === selectedId)) {
      setSelectedId(data.notes[0]?.note_id || null);
    }
  }

  async function loadInsights() {
    const data = await api.getInsights();
    setInsights(data.insights);
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      const action = authMode === "signup" ? api.signup : api.login;
      const payload =
        authMode === "signup"
          ? authForm
          : { email: authForm.email, password: authForm.password };

      const data = await action(payload);
      setUser(data.user);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleCreateNote() {
    try {
      setError("");
      const data = await api.createNote({
        title: "Untitled note",
        tags: [],
        category: ""
      });
      setSelectedId(data.note.note_id);
      await loadNotes();
      await loadInsights();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setNotes([]);
    setSelectedId(null);
  }

  async function saveDraftImmediately(noteId, nextDraft = draft) {
    if (!noteId) return null;
    window.clearTimeout(saveTimerRef.current);
    setSaving(true);

    try {
      const data = await api.updateNote(noteId, nextDraft);
      setNotes((current) =>
        current.map((note) => (note.note_id === noteId ? data.note : note))
      );
      await loadInsights();
      return data.note;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setSaving(false);
    }
  }

  function scheduleAutosave(nextDraft) {
    if (!selectedId) return;
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        await saveDraftImmediately(selectedId, nextDraft);
      } catch (err) {
        setError(err.message);
      }
    }, 700);
  }

  function updateDraft(field, value) {
    const nextDraft = { ...draft, [field]: value };
    setDraft(nextDraft);
    scheduleAutosave(nextDraft);
  }

  async function toggleArchive() {
    if (!selectedNote) return;
    setError("");
    const data = await api.updateNote(selectedId, { archived: !selectedNote.archived });
    setNotes((current) => current.map((note) => (note.note_id === selectedId ? data.note : note)));
    await loadNotes();
    await loadInsights();
  }

  async function togglePublic() {
    if (!selectedNote) return;
    setError("");
    const data = await api.updateNote(selectedId, { is_public: !selectedNote.is_public });
    setNotes((current) => current.map((note) => (note.note_id === selectedId ? data.note : note)));
  }

  async function generateSummary() {
    if (!selectedId) return;
    setError("");
    setAiMessage("");
    if (!draft.content.trim()) {
      setAiMessage("Pehle note content likhiye, phir Generate AI use kijiye.");
      return;
    }
    try {
      await saveDraftImmediately(selectedId, draft);
      setSaving(true);
      const data = await api.generateSummary(selectedId, { mode: aiMode });
      setNotes((current) => current.map((note) => (note.note_id === selectedId ? data.note : note)));
      if (data.ai?.warning) {
        setAiMessage(data.ai.warning);
      } else if (data.ai?.provider === "openai") {
        setAiMessage("AI insights generated with OpenAI.");
      } else if (data.ai?.provider === "local-fallback") {
        setAiMessage("Using demo AI mode.");
      }
      await loadInsights();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="shell"><div className="hero-card">Loading workspace...</div></div>;
  }

  if (sharedNote) {
    return (
      <div className="shell public-shell">
        <section className="public-note">
          <p className="eyebrow">Public shared note</p>
          <h1>{sharedNote.title}</h1>
          <p className="meta-line">Updated {formatDate(sharedNote.updated_at)}</p>
          <div className="chip-row">
            {sharedNote.category && <span className="chip">{sharedNote.category}</span>}
            {sharedNote.tags.map((tag) => <span className="chip" key={tag}>{tag}</span>)}
          </div>
          <article className="public-content">{sharedNote.content}</article>
          {sharedNote.ai_summary && (
            <section className="panel">
              <h2>AI summary</h2>
              <p>{sharedNote.ai_summary}</p>
            </section>
          )}
        </section>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="shell auth-shell">
        <section className="hero-card">
          <p className="eyebrow">Collaborative AI Notes</p>
          <h1>Think fast, capture cleanly, share intentionally.</h1>
          <p className="subtitle">
            A full-stack notes workspace with secure auth, autosave, tagging, AI summaries, public sharing, and weekly productivity signals.
          </p>
        </section>
        <form className="auth-card" onSubmit={handleAuthSubmit}>
          <div className="mode-switch">
            <button type="button" className={authMode === "login" ? "active" : ""} onClick={() => setAuthMode("login")}>Login</button>
            <button type="button" className={authMode === "signup" ? "active" : ""} onClick={() => setAuthMode("signup")}>Sign up</button>
          </div>
          {authMode === "signup" && (
            <label>
              Name
              <input value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} required />
            </label>
          )}
          <label>
            Email
            <input type="email" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} required />
          </label>
          <label>
            Password
            <input type="password" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} required />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary-btn" type="submit">
            {authMode === "signup" ? "Create account" : "Continue to workspace"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <p className="eyebrow">Workspace</p>
          <h2>{user.name}</h2>
          <p className="muted">{user.email}</p>
        </div>

        <button className="primary-btn" onClick={handleCreateNote}>New note</button>

        <div className="panel stack">
          <input
            placeholder="Search existing notes"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          />
          <input
            placeholder="Filter by tag"
            value={filters.tag}
            onChange={(e) => setFilters({ ...filters, tag: e.target.value })}
          />
          <select value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
            <option value="recent">Most recent</option>
            <option value="oldest">Oldest</option>
          </select>
          <select value={filters.archived} onChange={(e) => setFilters({ ...filters, archived: e.target.value })}>
            <option value="false">Active notes</option>
            <option value="true">Archived notes</option>
          </select>
        </div>

        <div className="notes-list">
          {notes.map((note) => (
            <button
              key={note.note_id}
              className={`note-list-item ${note.note_id === selectedId ? "selected" : ""}`}
              onClick={() => setSelectedId(note.note_id)}
            >
              <strong>{note.title}</strong>
              <span>{note.category || "No category"}</span>
              <small>{formatDate(note.updated_at)}</small>
            </button>
          ))}
        </div>

        <button className="ghost-btn" onClick={handleLogout}>Logout</button>
      </aside>

      <main className="main-content">
        {error && <p className="error">{error}</p>}
        {aiMessage && <p className="muted">{aiMessage}</p>}
        {selectedNote ? (
          <>
            <section className="editor-panel">
              <div className="editor-topbar">
                <div>
                  <h1>{selectedNote.title}</h1>
                  <p className="muted">
                    {saving ? "Saving..." : "All changes saved"} • Updated {formatDate(selectedNote.updated_at)}
                  </p>
                  <p className="muted">AI sirf note content se generate hota hai, search box se nahi.</p>
                </div>
                <div className="action-row">
                  <select value={aiMode} onChange={(e) => setAiMode(e.target.value)}>
                    <option value="auto">OpenAI mode</option>
                    <option value="local">Demo AI mode</option>
                  </select>
                  <button className="ghost-btn" onClick={toggleArchive}>
                    {selectedNote.archived ? "Restore" : "Archive"}
                  </button>
                  <button className="ghost-btn" onClick={togglePublic}>
                    {selectedNote.is_public ? "Make private" : "Share publicly"}
                  </button>
                  <button className="primary-btn" onClick={generateSummary}>Generate AI</button>
                </div>
              </div>

              <label>
                Title
                <input value={draft.title} onChange={(e) => updateDraft("title", e.target.value)} />
              </label>
              <label>
                Category
                <input value={draft.category} onChange={(e) => updateDraft("category", e.target.value)} />
              </label>
              <label>
                Tags
                <input
                  value={draft.tags.join(", ")}
                  onChange={(e) => updateDraft("tags", parseTags(e.target.value))}
                  placeholder="design, sprint, work"
                />
              </label>
              <label>
                Note content
                <textarea
                  rows="18"
                  value={draft.content}
                  onChange={(e) => updateDraft("content", e.target.value)}
                  placeholder="Yahan note ka content likhiye. AI summary isi text se banegi."
                />
              </label>
              {selectedNote.is_public && (
                <div className="share-box">
                  <span>Public link</span>
                  <a href={`${window.location.origin}/shared/${selectedNote.share_id}`} target="_blank" rel="noreferrer">
                    {`${window.location.origin}/shared/${selectedNote.share_id}`}
                  </a>
                </div>
              )}
            </section>

            <section className="side-panels">
              <div className="panel">
                <h3>AI summary</h3>
                <p>{selectedNote.ai_summary || "Generate AI insights to see a quick summary here."}</p>
              </div>
              <div className="panel">
                <h3>Action items</h3>
                <ul>
                  {(selectedNote.ai_action_items || []).map((item) => <li key={item}>{item}</li>)}
                </ul>
                {!selectedNote.ai_action_items?.length && <p>No extracted action items yet.</p>}
              </div>
              <div className="panel">
                <h3>Suggested title</h3>
                <p>{selectedNote.ai_suggested_title || "No suggestion yet."}</p>
              </div>
              <div className="panel">
                <h3>Productivity insights</h3>
                {insights ? (
                  <div className="stats-grid">
                    <div><strong>{insights.total_notes}</strong><span>Total notes</span></div>
                    <div><strong>{insights.ai_usage_statistics.generated_notes_count}</strong><span>AI runs</span></div>
                    <div><strong>{insights.weekly_activity_summary.notes_updated_last_7_days}</strong><span>Edited this week</span></div>
                  </div>
                ) : <p>Loading insights...</p>}
                {insights?.most_used_tags?.length ? (
                  <div className="chip-row">
                    {insights.most_used_tags.map((entry) => (
                      <span className="chip" key={entry.tag}>{entry.tag} ({entry.count})</span>
                    ))}
                  </div>
                ) : null}
                {insights?.recent_notes?.length ? (
                  <div className="recent-list">
                    {insights.recent_notes.map((note) => (
                      <div key={note.id} className="recent-item">
                        <strong>{note.title}</strong>
                        <span>{formatDate(note.updated_at)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
          </>
        ) : (
          <section className="empty-state">
            <h1>No note selected</h1>
            <p>Create a note to start your workspace.</p>
          </section>
        )}
      </main>
    </div>
  );
}
