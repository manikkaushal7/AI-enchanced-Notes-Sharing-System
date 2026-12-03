import { useEffect, useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../api/client";
import NoteCard from "../components/NoteCard";
import NoteChatModal from "../components/NoteChatModal";
import StudyModal from "../components/StudyModal";
import PracticeQuizModal from "../components/PracticeQuizModal";
import SearchResultsView from "../components/SearchResultsView";
import { useAuth } from "../context/AuthContext";

const initialUploadForm = {
  uploadMode: "simple",
  title: "",
  description: "",
  textContent: "",
  file: null
};

const getAssetUrl = (fileUrl) =>
  fileUrl ? `${import.meta.env.VITE_SERVER_URL || "http://localhost:5000"}${fileUrl}` : "";

const getInitials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "U";

const DashboardPage = () => {
  const { user, logout, setUser } = useAuth();
  const navigate = useNavigate();

  const [notes, setNotes] = useState([]);
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all"); // "all" | "my" | "pdf" | "text" | "ai"
  const [loadingNotes, setLoadingNotes] = useState(true);

  // Phase 6: Semantic Search states
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchSort, setSearchSort] = useState("relevance");
  const [searchViewActive, setSearchViewActive] = useState(false);
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("recent_searches_notes") || "[]");
    } catch (_e) {
      return [];
    }
  });

  const [profileOpen, setProfileOpen] = useState(false);
  const [uploadModalMode, setUploadModalMode] = useState(null); // null | "simple" | "quick"
  const [activeChatNote, setActiveChatNote] = useState(null);
  const [activeStudyNote, setActiveStudyNote] = useState(null);
  const [activeQuizData, setActiveQuizData] = useState(null);

  const [profileMessage, setProfileMessage] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadMessage, setUploadMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [leaderboard, setLeaderboard] = useState([]);
  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState([]);

  const [uploadForm, setUploadForm] = useState(initialUploadForm);
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || "",
    username: user?.username || "",
    bio: user?.bio || "",
    photo: null
  });

  useEffect(() => {
    fetchNotes();
    fetchLeaderboard();
  }, []);

  useEffect(() => {
    setProfileForm({
      fullName: user?.fullName || "",
      username: user?.username || "",
      bio: user?.bio || "",
      photo: null
    });
  }, [user]);

  const fetchNotes = async (search = "") => {
    try {
      setLoadingNotes(true);
      const { data } = await api.get(`/notes${search ? `?q=${encodeURIComponent(search)}` : ""}`);
      setNotes(data);
    } catch (err) {
      console.error("Failed to load notes:", err);
    } finally {
      setLoadingNotes(false);
    }
  };

  const handleSemanticSearch = async (searchQuery = query, filter = activeFilter, sort = searchSort) => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchViewActive(false);
      fetchNotes("");
      return;
    }

    setSearchViewActive(true);
    setIsSearching(true);
    try {
      const { data } = await api.get(
        `/notes/search?q=${encodeURIComponent(trimmed)}&filter=${filter}&sort=${sort}`
      );
      setSearchResults(data.results || []);

      setRecentSearches((prev) => {
        const updated = [trimmed, ...prev.filter((q) => q.toLowerCase() !== trimmed.toLowerCase())].slice(0, 8);
        try {
          localStorage.setItem("recent_searches_notes", JSON.stringify(updated));
        } catch (_e) {}
        return updated;
      });
    } catch (err) {
      console.error("Semantic search error:", err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleClearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem("recent_searches_notes");
    } catch (_e) {}
  };

  const fetchLeaderboard = async () => {
    try {
      const { data } = await api.get("/users/leaderboard");
      setLeaderboard(data);
    } catch (err) {
      console.error("Failed to load leaderboard:", err);
    }
  };

  const searchUsers = async () => {
    if (!userQuery.trim()) {
      setUserResults([]);
      return;
    }
    try {
      const { data } = await api.get(`/users/search?q=${encodeURIComponent(userQuery)}`);
      setUserResults(data);
    } catch (err) {
      console.error("User search failed:", err);
    }
  };

  const openUploadModal = (mode = "simple") => {
    setUploadMessage("");
    setUploadForm(
      mode === "quick"
        ? {
            uploadMode: "quick",
            title: "quick",
            description: "",
            textContent: "",
            file: null
          }
        : initialUploadForm
    );
    setUploadModalMode(mode);
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      setUploadForm((prev) => ({
        ...prev,
        file: droppedFile,
        title: prev.title || droppedFile.name.replace(/\.[^/.]+$/, "")
      }));
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      setUploadForm((prev) => ({
        ...prev,
        file: selectedFile,
        title: prev.title || selectedFile.name.replace(/\.[^/.]+$/, "")
      }));
    }
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    setUploadMessage("");
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("uploadMode", uploadForm.uploadMode);
      formData.append("title", uploadForm.uploadMode === "quick" ? "quick" : uploadForm.title);
      formData.append("description", uploadForm.description);
      formData.append("textContent", uploadForm.textContent);
      if (uploadForm.file) {
        formData.append("file", uploadForm.file);
      }

      const { data } = await api.post("/notes", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });

      setNotes((current) => [data, ...current]);
      setUploadForm(initialUploadForm);
      setUploadMessage("Note published successfully.");
      setTimeout(() => setUploadModalMode(null), 800);
      fetchLeaderboard();
    } catch (error) {
      setUploadMessage(error.response?.data?.message || "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleToggleLike = async (noteId) => {
    try {
      const { data } = await api.post(`/notes/${noteId}/like`);
      setNotes((current) => current.map((note) => (note._id === noteId ? data : note)));
      fetchLeaderboard();
    } catch (err) {
      console.error("Like toggle failed:", err);
    }
  };

  const handleNoteUpdated = (updatedNote) => {
    if (!updatedNote?._id) return;
    setNotes((current) =>
      current.map((note) => (note._id === updatedNote._id ? updatedNote : note))
    );
    setActiveQuizData((current) =>
      current?.note?._id === updatedNote._id
        ? { ...current, note: updatedNote, questionsData: updatedNote.practiceQuestions || current.questionsData }
        : current
    );
  };

  const toggleFollow = async (targetId) => {
    try {
      await api.post(`/users/${targetId}/follow`);
      const refreshed = await api.get("/auth/me");
      setUser(refreshed.data);
      searchUsers();
      fetchLeaderboard();
    } catch (err) {
      console.error("Toggle follow failed:", err);
    }
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    setProfileMessage("");

    try {
      const formData = new FormData();
      formData.append("fullName", profileForm.fullName);
      formData.append("username", profileForm.username);
      formData.append("bio", profileForm.bio);
      if (profileForm.photo) {
        formData.append("photo", profileForm.photo);
      }

      const { data } = await api.put("/users/me", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });

      setUser(data);
      setProfileForm((current) => ({ ...current, photo: null }));
      setProfileMessage("Profile updated successfully.");
      setTimeout(() => setProfileOpen(false), 900);
    } catch (error) {
      setProfileMessage(error.response?.data?.message || "Profile update failed.");
    } finally {
      setSavingProfile(false);
    }
  };

  // Filter notes based on active category
  const filteredNotes = useMemo(() => {
    if (!notes) return [];
    return notes.filter((n) => {
      if (activeFilter === "my") {
        return String(n.uploader?._id || n.uploader) === String(user?._id);
      }
      if (activeFilter === "pdf") {
        return n.fileType === "pdf" || n.fileName?.toLowerCase().endsWith(".pdf");
      }
      if (activeFilter === "text") {
        return n.fileType === "text" || n.fileType === "assignment" || (!n.fileName && n.textContent);
      }
      if (activeFilter === "ai") {
        return n.aiProcessed || n.quickSummary || n.summary || n.practiceQuestions;
      }
      return true;
    });
  }, [notes, activeFilter, user?._id]);

  // Real statistics derived from database
  const myUploadsCount = useMemo(() => {
    return notes.filter((n) => String(n.uploader?._id || n.uploader) === String(user?._id)).length;
  }, [notes, user?._id]);

  const myLikedCount = useMemo(() => {
    return notes.filter((n) => n.likes?.some((id) => String(id) === String(user?._id))).length;
  }, [notes, user?._id]);

  return (
    <div className="app-shell">
      {/* Topbar / Navigation */}
      <header className="topbar">
        <div className="topbar-brand">
          <div className="topbar-logo">✦</div>
          <div className="topbar-title-group">
            <span className="eyebrow">Study Workspace</span>
            <h1>Notes Sharing</h1>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            className="primary-btn btn-sm"
            type="button"
            onClick={() => openUploadModal("simple")}
          >
            <span>+</span> Upload Note
          </button>
          <button
            className="secondary-btn btn-sm"
            type="button"
            onClick={() => openUploadModal("quick")}
          >
            ⚡ Quick Post
          </button>
          <Link className="nav-link-btn" to="/messages">
            💬 Messages
          </Link>
          {user?.role === "admin" && (
            <Link className="nav-link-btn" to="/admin">
              🛡️ Admin
            </Link>
          )}

          <div
            className="topbar-user-pill"
            role="button"
            tabIndex={0}
            onClick={() => setProfileOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") setProfileOpen(true);
            }}
            title="Edit your profile"
          >
            {user?.photoUrl ? (
              <img
                className="avatar avatar-xs"
                src={getAssetUrl(user.photoUrl)}
                alt={user.fullName}
              />
            ) : (
              <span className="avatar avatar-xs avatar-fallback">
                {getInitials(user?.fullName || user?.username)}
              </span>
            )}
            <span className="topbar-user-name">@{user?.username}</span>
          </div>

          <button
            className="secondary-btn btn-sm"
            type="button"
            onClick={logout}
            title="Log out"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Hero Banner with Live Real Stats */}
      <section className="dashboard-hero-banner">
        <div className="hero-left">
          <h2>Welcome, {user?.fullName || user?.username}!</h2>
          <p>Explore peer notes, run AI-powered practice quizzes, or ask questions to study smarter.</p>
        </div>

        <div className="hero-stats-row">
          <div className="hero-stat-item">
            <span className="stat-item-label">Total Notes</span>
            <span className="stat-item-val">{notes.length}</span>
          </div>
          <div className="hero-stat-item">
            <span className="stat-item-label">Your Uploads</span>
            <span className="stat-item-val">{myUploadsCount}</span>
          </div>
          <div className="hero-stat-item">
            <span className="stat-item-label">Liked Notes</span>
            <span className="stat-item-val">{myLikedCount}</span>
          </div>
        </div>
      </section>

      {/* Main Layout: Notes Stream + Sidebar */}
      <div className="dashboard-layout">
        {/* Left Column: Search, Filters, and Notes Grid */}
        <section className="notes-stream-container">
          {query.trim() || searchViewActive ? (
            <SearchResultsView
              query={query}
              onQueryChange={(newQ) => setQuery(newQ)}
              onSearch={(newQ) => handleSemanticSearch(newQ, activeFilter, searchSort)}
              results={searchResults}
              loading={isSearching}
              activeFilter={activeFilter}
              onFilterChange={(newF) => {
                setActiveFilter(newF);
                handleSemanticSearch(query, newF, searchSort);
              }}
              activeSort={searchSort}
              onSortChange={(newS) => {
                setSearchSort(newS);
                handleSemanticSearch(query, activeFilter, newS);
              }}
              onOpenStudy={(n, tab = "guide") => setActiveStudyNote({ note: n, tab })}
              onOpenQuiz={(n, questionsData) => setActiveQuizData({ note: n, questionsData })}
              onOpenChat={(n, prompt = "") => setActiveChatNote({ note: n, initialPrompt: prompt })}
              onToggleLike={handleToggleLike}
              currentUserId={user?._id}
              recentSearches={recentSearches}
              onClearRecentSearches={handleClearRecentSearches}
            />
          ) : (
            <>
              <div className="dashboard-controls-card">
                <div className="search-input-wrapper">
                  <span className="search-icon-svg">🔍</span>
                  <input
                    placeholder="Search notes by natural question, concept, or keywords..."
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      handleSemanticSearch(e.target.value, activeFilter, searchSort);
                    }}
                    onFocus={() => {
                      setSearchViewActive(true);
                    }}
                  />
                  <button
                    type="button"
                    className="ai-search-toggle-btn"
                    onClick={() => setSearchViewActive(true)}
                    title="Open Knowt-style Semantic Search"
                  >
                    ✨ AI Search
                  </button>
                </div>

                {/* Category Filter Pills */}
                <div className="filter-pills-row">
                  <button
                    type="button"
                    className={`filter-pill ${activeFilter === "all" ? "active" : ""}`}
                    onClick={() => setActiveFilter("all")}
                  >
                    All Notes ({notes.length})
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${activeFilter === "my" ? "active" : ""}`}
                    onClick={() => setActiveFilter("my")}
                  >
                    My Uploads ({myUploadsCount})
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${activeFilter === "pdf" ? "active" : ""}`}
                    onClick={() => setActiveFilter("pdf")}
                  >
                    📄 PDFs
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${activeFilter === "text" ? "active" : ""}`}
                    onClick={() => setActiveFilter("text")}
                  >
                    📝 Text & Assignments
                  </button>
                  <button
                    type="button"
                    className={`filter-pill ${activeFilter === "ai" ? "active" : ""}`}
                    onClick={() => setActiveFilter("ai")}
                  >
                    ✨ AI Summarized
                  </button>
                </div>
              </div>

              {/* Notes Grid */}
              {loadingNotes ? (
                <div className="empty-state">
                  <div className="typing-indicator">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                  <p>Loading study notes...</p>
                </div>
              ) : filteredNotes.length > 0 ? (
                <div className="notes-grid">
                  {filteredNotes.map((note) => (
                    <NoteCard
                      key={note._id}
                      note={note}
                      currentUserId={user?._id}
                      onToggleLike={handleToggleLike}
                      onOpenChat={(n, prompt = "") => setActiveChatNote({ note: n, initialPrompt: prompt })}
                      onOpenStudy={(n, tab = "guide") => setActiveStudyNote({ note: n, tab })}
                      onOpenQuiz={(n, questionsData, onReconfigure) =>
                        setActiveQuizData({ note: n, questionsData, onReconfigure })
                      }
                      onNoteUpdated={handleNoteUpdated}
                    />
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <div className="empty-state-icon">📚</div>
                  <h3>No notes found</h3>
                  <p>
                    {activeFilter === "my"
                      ? "You haven't uploaded any notes yet. Share your study material to get started!"
                      : "No notes available in this category."}
                  </p>
                  <button
                    className="primary-btn btn-sm"
                    type="button"
                    onClick={() => openUploadModal("simple")}
                  >
                    + Upload a Note
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Right Sidebar: Leaderboard & User Discovery */}
        <aside className="dashboard-aside">
          {/* Top Leaderboard */}
          <section className="panel side-panel">
            <div className="panel-heading">
              <div>
                <h2>Top Contributors</h2>
                <p className="section-copy">Students with the most helpful notes.</p>
              </div>
            </div>

            <div className="compact-user-list">
              {leaderboard.slice(0, 5).map((person, index) => (
                <div className="user-card" key={person._id}>
                  <div className="user-card-main">
                    <span className="leader-rank">#{index + 1}</span>
                    {person.photoUrl ? (
                      <img
                        className="avatar avatar-md"
                        src={getAssetUrl(person.photoUrl)}
                        alt={person.fullName}
                      />
                    ) : (
                      <div className="avatar avatar-md avatar-fallback">
                        {getInitials(person.fullName)}
                      </div>
                    )}
                    <div>
                      <strong>{person.fullName}</strong>
                      <p>@{person.username}</p>
                    </div>
                  </div>
                  <div className="leaderboard-meta">
                    <span>❤️ {person.totalLikes || 0} likes</span>
                    <span>📑 {person.totalPosts || 0} notes</span>
                    <span>👥 {person.followersCount || 0}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* User Search & Follow */}
          <section className="panel side-panel">
            <div className="panel-heading">
              <div>
                <h2>Find Classmates</h2>
                <p className="section-copy">Connect with peers and direct message.</p>
              </div>
            </div>

            <div className="search-input-wrapper">
              <span className="search-icon-svg">🔍</span>
              <input
                placeholder="Search peers by name or username..."
                value={userQuery}
                onChange={(e) => {
                  setUserQuery(e.target.value);
                  if (e.target.value.trim().length > 1) {
                    searchUsers();
                  } else {
                    setUserResults([]);
                  }
                }}
              />
            </div>

            {userResults.length > 0 && (
              <div className="compact-user-list">
                {userResults.map((person) => {
                  const isFollowing = user?.following?.includes(person._id);
                  return (
                    <div className="user-card" key={person._id}>
                      <div className="user-card-main">
                        {person.photoUrl ? (
                          <img
                            className="avatar avatar-md"
                            src={getAssetUrl(person.photoUrl)}
                            alt={person.fullName}
                          />
                        ) : (
                          <div className="avatar avatar-md avatar-fallback">
                            {getInitials(person.fullName)}
                          </div>
                        )}
                        <div>
                          <strong>{person.fullName}</strong>
                          <p>@{person.username}</p>
                        </div>
                      </div>
                      <div className="action-row-stack">
                        <button
                          className="secondary-btn btn-sm"
                          type="button"
                          onClick={() => navigate(`/messages?user=${person._id}`)}
                        >
                          Chat
                        </button>
                        <button
                          className="secondary-btn btn-sm"
                          type="button"
                          onClick={() => toggleFollow(person._id)}
                        >
                          {isFollowing ? "Unfollow" : "Follow"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* =========================================================================
          PROFILE MODAL
         ========================================================================= */}
      {profileOpen && (
        <div className="modal-overlay" role="presentation" onClick={() => setProfileOpen(false)}>
          <section
            className="panel profile-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Edit Profile"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-heading">
              <div>
                <h2>Student Profile</h2>
                <p className="section-copy">Manage your account information and avatar.</p>
              </div>
              <button className="secondary-btn btn-sm" type="button" onClick={() => setProfileOpen(false)}>
                ✕ Close
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "1rem", margin: "1rem 0" }}>
              {user?.photoUrl ? (
                <img
                  className="avatar avatar-lg"
                  src={getAssetUrl(user.photoUrl)}
                  alt={user.fullName}
                />
              ) : (
                <div className="avatar avatar-lg avatar-fallback">{getInitials(user?.fullName)}</div>
              )}
              <div>
                <h3 style={{ margin: 0 }}>{user?.fullName}</h3>
                <p style={{ margin: "2px 0 0", color: "var(--text-muted)", fontSize: "0.85rem" }}>
                  @{user?.username} • {user?.email}
                </p>
              </div>
            </div>

            <form onSubmit={handleProfileSave} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Full Name
                </label>
                <input
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, fullName: e.target.value }))}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Username
                </label>
                <input
                  value={profileForm.username}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, username: e.target.value }))}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Bio
                </label>
                <textarea
                  placeholder="Tell peers what subjects or degree you are studying..."
                  value={profileForm.bio}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, bio: e.target.value }))}
                />
              </div>

              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Profile Picture
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    setProfileForm((prev) => ({
                      ...prev,
                      photo: e.target.files?.[0] || null
                    }))
                  }
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.5rem" }}>
                <button
                  className="secondary-btn"
                  type="button"
                  onClick={() => setProfileOpen(false)}
                >
                  Cancel
                </button>
                <button className="primary-btn" type="submit" disabled={savingProfile}>
                  {savingProfile ? "Saving Changes..." : "Save Profile"}
                </button>
              </div>

              {profileMessage && <p className="status-text">{profileMessage}</p>}
            </form>
          </section>
        </div>
      )}

      {/* =========================================================================
          REDESIGNED UPLOAD MODAL WITH DRAG & DROP
         ========================================================================= */}
      {uploadModalMode && (
        <div className="modal-overlay" role="presentation" onClick={() => setUploadModalMode(null)}>
          <section
            className="panel profile-modal upload-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Upload Note"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-heading">
              <div>
                <h2>{uploadModalMode === "quick" ? "⚡ Quick Note Post" : "📤 Upload Study Notes"}</h2>
                <p className="section-copy">
                  {uploadModalMode === "quick"
                    ? "Share quick text or paste excerpts directly."
                    : "Upload PDFs, lecture slides, assignments, or study notes."}
                </p>
              </div>
              <button
                className="secondary-btn btn-sm"
                type="button"
                onClick={() => setUploadModalMode(null)}
              >
                ✕ Close
              </button>
            </div>

            <form onSubmit={handleUpload} style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
              {uploadModalMode !== "quick" && (
                <div>
                  <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                    Note Title *
                  </label>
                  <input
                    placeholder="e.g. Operating Systems - Process Scheduling"
                    value={uploadForm.title}
                    onChange={(e) => setUploadForm((prev) => ({ ...prev, title: e.target.value }))}
                    required
                  />
                </div>
              )}

              {uploadModalMode !== "quick" && (
                <div>
                  <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                    Subject / Description (Optional)
                  </label>
                  <textarea
                    placeholder="Briefly describe what this note covers..."
                    value={uploadForm.description}
                    onChange={(e) => setUploadForm((prev) => ({ ...prev, description: e.target.value }))}
                  />
                </div>
              )}

              {/* Drag and Drop Zone */}
              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  Attach Document or PDF
                </label>
                <div
                  className={`dropzone-container ${dragActive ? "drag-active" : ""}`}
                  onDragEnter={handleDrag}
                  onDragLeave={handleDrag}
                  onDragOver={handleDrag}
                  onDrop={handleDrop}
                  onClick={() => document.getElementById("file-upload-input")?.click()}
                >
                  <div className="dropzone-icon">📄</div>
                  <div>
                    <div className="dropzone-title">Click to browse or drag & drop file</div>
                    <div className="dropzone-sub">Supported formats: PDF, TXT, DOC, DOCX, Images</div>
                  </div>
                  <input
                    id="file-upload-input"
                    type="file"
                    accept="image/*,.pdf,.txt,.doc,.docx"
                    style={{ display: "none" }}
                    onChange={handleFileChange}
                  />
                </div>

                {uploadForm.file && (
                  <div className="file-selected-chip">
                    <span className="selected-file-name">
                      📎 {uploadForm.file.name} ({(uploadForm.file.size / 1024).toFixed(1)} KB)
                    </span>
                    <button
                      type="button"
                      className="text-toggle-btn"
                      onClick={() => setUploadForm((prev) => ({ ...prev, file: null }))}
                    >
                      ✕ Remove
                    </button>
                  </div>
                )}
              </div>

              {/* Quick Text Area */}
              <div>
                <label style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", display: "block", marginBottom: "4px" }}>
                  {uploadModalMode === "quick" ? "Note Text *" : "Pasted Text Content (Optional)"}
                </label>
                <textarea
                  placeholder={
                    uploadModalMode === "quick"
                      ? "Write or paste your study notes, definitions, or code here..."
                      : "Optional: paste raw text directly if you don't have a file attached."
                  }
                  value={uploadForm.textContent}
                  onChange={(e) => setUploadForm((prev) => ({ ...prev, textContent: e.target.value }))}
                  required={uploadModalMode === "quick" && !uploadForm.file}
                />
              </div>

              {uploadMessage && (
                <div className={uploadMessage.includes("success") ? "chat-info-banner" : "status-error-inline"}>
                  {uploadMessage}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.5rem" }}>
                <button
                  className="secondary-btn"
                  type="button"
                  onClick={() => setUploadModalMode(null)}
                  disabled={uploading}
                >
                  Cancel
                </button>
                <button className="primary-btn" type="submit" disabled={uploading}>
                  {uploading ? "Publishing note..." : "Publish Note"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Active AI Chatbot Modal */}
      {activeChatNote && (
        <NoteChatModal
          note={activeChatNote.note || activeChatNote}
          initialPrompt={activeChatNote.initialPrompt || ""}
          onClose={() => setActiveChatNote(null)}
        />
      )}

      {/* Active AI Study Hub Modal */}
      {activeStudyNote && (
        <StudyModal
          note={activeStudyNote.note || activeStudyNote}
          initialTab={activeStudyNote.tab || "guide"}
          onClose={() => setActiveStudyNote(null)}
          onOpenChat={(n, prompt) => {
            setActiveStudyNote(null);
            setActiveChatNote({ note: n, initialPrompt: prompt });
          }}
          onNoteUpdated={handleNoteUpdated}
        />
      )}

      {/* Active Interactive Practice Quiz Modal */}
      {activeQuizData && (
        <PracticeQuizModal
          note={activeQuizData.note}
          questionsData={activeQuizData.questionsData}
          onClose={() => setActiveQuizData(null)}
          onNoteUpdated={handleNoteUpdated}
          onReconfigure={() => {
            const reconf = activeQuizData.onReconfigure;
            setActiveQuizData(null);
            if (reconf) reconf();
          }}
        />
      )}
    </div>
  );
};

export default DashboardPage;
