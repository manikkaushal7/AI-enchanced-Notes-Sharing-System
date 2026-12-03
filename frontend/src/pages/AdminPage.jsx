import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/client";

const formatDate = (value) =>
  new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });

const AdminPage = () => {
  const [data, setData] = useState({ counts: { users: 0, notes: 0 }, users: [], notes: [] });
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [userSearch, setUserSearch] = useState("");
  const [noteSearch, setNoteSearch] = useState("");

  const normalize = (value) => String(value || "").toLowerCase();

  const filteredUsers = useMemo(() => {
    const query = normalize(userSearch).trim();
    if (!query) return data.users;

    return data.users.filter((user) =>
      [
        user.fullName,
        user.username,
        user.email,
        user.role,
        user.createdAt ? formatDate(user.createdAt) : ""
      ]
        .map(normalize)
        .some((field) => field.includes(query))
    );
  }, [data.users, userSearch]);

  const filteredNotes = useMemo(() => {
    const query = normalize(noteSearch).trim();
    if (!query) return data.notes;

    return data.notes.filter((note) =>
      [
        note.title,
        note.description,
        note.fileType,
        note.uploader?.fullName,
        note.uploader?.username,
        note.uploader?.email,
        note.createdAt ? formatDate(note.createdAt) : ""
      ]
        .map(normalize)
        .some((field) => field.includes(query))
    );
  }, [data.notes, noteSearch]);

  const loadAdminData = async () => {
    try {
      setLoading(true);
      const response = await api.get("/admin/overview");
      setData(response.data);
    } catch (error) {
      setStatus(error.response?.data?.message || "Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const deleteUser = async (userId, name) => {
    const confirmed = window.confirm(
      `Delete user "${name}" and all their published items and messages?`
    );
    if (!confirmed) return;

    try {
      await api.delete(`/admin/users/${userId}`);
      setStatus("User removed successfully.");
      loadAdminData();
    } catch (error) {
      setStatus(error.response?.data?.message || "Failed to delete user.");
    }
  };

  const deleteNote = async (noteId, title) => {
    const confirmed = window.confirm(`Delete published item "${title}"?`);
    if (!confirmed) return;

    try {
      await api.delete(`/admin/notes/${noteId}`);
      setStatus("Published note removed successfully.");
      loadAdminData();
    } catch (error) {
      setStatus(error.response?.data?.message || "Failed to delete published note.");
    }
  };

  if (loading) {
    return (
      <div className="empty-state" style={{ minHeight: "60vh", justifyContent: "center" }}>
        <div className="typing-indicator">
          <span></span>
          <span></span>
          <span></span>
        </div>
        <p>Loading administrative workspace...</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* Topbar */}
      <header className="topbar">
        <div className="topbar-brand">
          <div className="topbar-logo" style={{ background: "linear-gradient(135deg, #0284c7, #2563eb)" }}>
            🛡️
          </div>
          <div>
            <span className="eyebrow">System Administration</span>
            <h1 style={{ fontSize: "1.15rem" }}>Admin Portal</h1>
          </div>
        </div>

        <div className="topbar-actions">
          <Link className="secondary-btn btn-sm" to="/">
            ← Back to Dashboard
          </Link>
        </div>
      </header>

      {/* Metrics Grid */}
      <section className="stats-grid">
        <article className="stat-card">
          <span>Registered Users</span>
          <strong>{data.counts.users}</strong>
        </article>
        <article className="stat-card">
          <span>Total Published Notes</span>
          <strong>{data.counts.notes}</strong>
        </article>
        <article className="stat-card">
          <span>Filtered Users</span>
          <strong>{filteredUsers.length}</strong>
        </article>
        <article className="stat-card">
          <span>Filtered Notes</span>
          <strong>{filteredNotes.length}</strong>
        </article>
      </section>

      {status && (
        <div className="chat-info-banner" style={{ marginBottom: "1rem" }}>
          {status}
        </div>
      )}

      {/* Admin Content Grid */}
      <div className="admin-grid">
        {/* Users Management */}
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2 style={{ fontSize: "1.1rem" }}>User Management</h2>
              <p className="section-copy">{filteredUsers.length} of {data.users.length} registered</p>
            </div>
          </div>

          <div className="search-input-wrapper" style={{ marginBottom: "1rem" }}>
            <span className="search-icon-svg">🔍</span>
            <input
              type="search"
              placeholder="Search by name, username, email, or role..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />
          </div>

          <div style={{ maxHeight: "480px", overflowY: "auto" }}>
            {filteredUsers.length ? (
              filteredUsers.map((u) => (
                <article className="admin-card" key={u._id}>
                  <div>
                    <strong style={{ fontSize: "0.9rem" }}>{u.fullName}</strong>
                    <div className="admin-meta-row">
                      <span>@{u.username}</span>
                      <span>•</span>
                      <span>{u.email}</span>
                      <span className={`pill ${u.role === "admin" ? "badge-assignment" : ""}`}>
                        {u.role}
                      </span>
                    </div>
                    <span style={{ fontSize: "0.72rem", color: "var(--text-subtle)", display: "block", marginTop: "2px" }}>
                      Joined: {formatDate(u.createdAt)}
                    </span>
                  </div>

                  <button
                    className="danger-btn btn-sm"
                    type="button"
                    disabled={u.role === "admin"}
                    onClick={() => deleteUser(u._id, u.fullName)}
                  >
                    {u.role === "admin" ? "Protected" : "Delete"}
                  </button>
                </article>
              ))
            ) : (
              <div className="empty-state" style={{ padding: "1.5rem" }}>
                No users match your search.
              </div>
            )}
          </div>
        </section>

        {/* Notes Management */}
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2 style={{ fontSize: "1.1rem" }}>Published Notes</h2>
              <p className="section-copy">{filteredNotes.length} of {data.notes.length} uploaded</p>
            </div>
          </div>

          <div className="search-input-wrapper" style={{ marginBottom: "1rem" }}>
            <span className="search-icon-svg">🔍</span>
            <input
              type="search"
              placeholder="Search by title, description, or author..."
              value={noteSearch}
              onChange={(e) => setNoteSearch(e.target.value)}
            />
          </div>

          <div style={{ maxHeight: "480px", overflowY: "auto" }}>
            {filteredNotes.length ? (
              filteredNotes.map((n) => (
                <article className="admin-card" key={n._id}>
                  <div>
                    <strong style={{ fontSize: "0.9rem" }}>{n.title}</strong>
                    <p style={{ fontSize: "0.78rem", color: "var(--text-secondary)", margin: "2px 0" }}>
                      {n.description || "No description"}
                    </p>
                    <div className="admin-meta-row">
                      <span className="pill badge-pdf">{n.fileType || "doc"}</span>
                      <span>By @{n.uploader?.username || "unknown"}</span>
                    </div>
                    <span style={{ fontSize: "0.72rem", color: "var(--text-subtle)", display: "block", marginTop: "2px" }}>
                      Uploaded: {formatDate(n.createdAt)}
                    </span>
                  </div>

                  <button
                    className="danger-btn btn-sm"
                    type="button"
                    onClick={() => deleteNote(n._id, n.title)}
                  >
                    Delete
                  </button>
                </article>
              ))
            ) : (
              <div className="empty-state" style={{ padding: "1.5rem" }}>
                No notes match your search.
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default AdminPage;
