import { useState, useMemo } from "react";

const POPULAR_SUGGESTIONS = [
  "Photosynthesis",
  "How do plants prepare their food?",
  "Java Inheritance",
  "CPU Scheduling",
  "Operating Systems",
  "Data Structures",
  "Machine Learning",
  "Computer Networks",
  "Database SQL"
];

const SearchResultsView = ({
  query,
  onQueryChange,
  onSearch,
  results = [],
  loading = false,
  activeFilter = "all",
  onFilterChange,
  activeSort = "relevance",
  onSortChange,
  onOpenStudy,
  onOpenQuiz,
  onOpenChat,
  onToggleLike,
  currentUserId,
  recentSearches = [],
  onClearRecentSearches
}) => {
  const [showRecent, setShowRecent] = useState(false);

  // Filter results client-side for immediate responsiveness
  const filteredResults = useMemo(() => {
    if (!results) return [];
    return results.filter((item) => {
      const n = item.note;
      if (!n) return false;
      if (activeFilter === "my") {
        return String(n.uploader?._id || n.uploader) === String(currentUserId);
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
  }, [results, activeFilter, currentUserId]);

  const handleClear = () => {
    onQueryChange("");
    onSearch("");
  };

  const handleSelectSuggestion = (suggestion) => {
    onQueryChange(suggestion);
    onSearch(suggestion);
    setShowRecent(false);
  };

  return (
    <div className="search-results-view">
      {/* Prominent Search Header */}
      <div className="knowt-search-banner">
        <div className="knowt-search-header-text">
          <span className="knowt-eyebrow">AI Semantic Search</span>
          <h2>Find study materials by topic, concept, or natural question</h2>
        </div>

        {/* Enhanced Search Input */}
        <div className="knowt-search-bar-wrapper">
          <span className="search-lens-icon">🔍</span>
          <input
            className="knowt-search-input"
            type="text"
            placeholder="Try 'How do plants prepare their food?' or 'Explain inheritance in Java'..."
            value={query}
            onChange={(e) => {
              onQueryChange(e.target.value);
              onSearch(e.target.value);
            }}
            onFocus={() => setShowRecent(true)}
          />
          {query && (
            <button
              type="button"
              className="clear-search-btn"
              onClick={handleClear}
              title="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        {/* Popular Suggestions & Recent Searches */}
        <div className="search-suggestions-row">
          <span className="suggestion-label">Suggested:</span>
          <div className="suggestion-chips-scroll">
            {POPULAR_SUGGESTIONS.map((item, idx) => (
              <button
                key={idx}
                type="button"
                className="suggestion-chip"
                onClick={() => handleSelectSuggestion(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {/* Recent Searches dropdown if focused */}
        {showRecent && recentSearches && recentSearches.length > 0 && (
          <div className="recent-searches-box">
            <div className="recent-searches-top">
              <span>🕒 Recent Searches</span>
              <button
                type="button"
                className="clear-recent-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onClearRecentSearches && onClearRecentSearches();
                }}
              >
                Clear all
              </button>
            </div>
            <div className="recent-chips-list">
              {recentSearches.map((term, idx) => (
                <button
                  key={idx}
                  type="button"
                  className="recent-chip"
                  onClick={() => handleSelectSuggestion(term)}
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Control Bar: Result Stats, Filters, and Sorting */}
      <div className="search-controls-bar">
        <div className="results-count-badge">
          {loading ? (
            <span>Searching peer notes...</span>
          ) : (
            <span>
              Found <strong>{filteredResults.length}</strong> {filteredResults.length === 1 ? "note" : "notes"}
              {query ? ` for "${query}"` : ""}
            </span>
          )}
        </div>

        {/* Filter Pills */}
        <div className="search-filter-pills">
          <button
            type="button"
            className={`filter-pill ${activeFilter === "all" ? "active" : ""}`}
            onClick={() => onFilterChange("all")}
          >
            All
          </button>
          <button
            type="button"
            className={`filter-pill ${activeFilter === "pdf" ? "active" : ""}`}
            onClick={() => onFilterChange("pdf")}
          >
            📄 PDFs
          </button>
          <button
            type="button"
            className={`filter-pill ${activeFilter === "text" ? "active" : ""}`}
            onClick={() => onFilterChange("text")}
          >
            📝 Text
          </button>
          <button
            type="button"
            className={`filter-pill ${activeFilter === "ai" ? "active" : ""}`}
            onClick={() => onFilterChange("ai")}
          >
            ✨ AI Ready
          </button>
          <button
            type="button"
            className={`filter-pill ${activeFilter === "my" ? "active" : ""}`}
            onClick={() => onFilterChange("my")}
          >
            👤 My Notes
          </button>
        </div>

        {/* Sorting Dropdown */}
        <div className="search-sort-group">
          <label htmlFor="search-sort-select">Sort by:</label>
          <select
            id="search-sort-select"
            value={activeSort}
            onChange={(e) => onSortChange(e.target.value)}
            className="search-sort-select"
          >
            <option value="relevance">Best Match (Relevance)</option>
            <option value="newest">Newest First</option>
            <option value="likes">Most Liked</option>
          </select>
        </div>
      </div>

      {/* Loading Skeletons */}
      {loading && (
        <div className="search-loading-skeletons">
          {[1, 2, 3].map((n) => (
            <div key={n} className="search-skeleton-card">
              <div className="skeleton-line skeleton-title"></div>
              <div className="skeleton-line skeleton-meta"></div>
              <div className="skeleton-line skeleton-desc"></div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && filteredResults.length === 0 && (
        <div className="search-empty-state">
          <div className="empty-search-icon">🔍</div>
          <h3>No notes match your search</h3>
          <p>
            We couldn&apos;t find any notes matching <strong>&ldquo;{query}&rdquo;</strong>. Try searching for a broader
            subject or pick one of these popular study concepts:
          </p>
          <div className="empty-state-suggestions">
            {POPULAR_SUGGESTIONS.slice(0, 6).map((item, idx) => (
              <button
                key={idx}
                type="button"
                className="suggestion-chip"
                onClick={() => handleSelectSuggestion(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Results Cards List */}
      {!loading && filteredResults.length > 0 && (
        <div className="search-results-list">
          {filteredResults.map((item) => {
            const note = item.note;
            if (!note) return null;

            const isLiked = note.likes?.some((id) => String(id) === String(currentUserId));
            const score = item.relevancePercent || 0;

            const matchPillClass =
              score >= 70 ? "score-high" : score >= 40 ? "score-med" : "score-standard";

            return (
              <article key={note._id} className="search-result-card">
                {/* Header: Relevance + Match Reason + File Type */}
                <div className="result-card-top">
                  <div className="result-badge-group">
                    {query && score > 0 && (
                      <span className={`relevance-badge ${matchPillClass}`}>
                        ✨ {score}% Match
                      </span>
                    )}
                    {item.matchReason && query && (
                      <span className="match-reason-pill">
                        🎯 {item.matchReason}
                      </span>
                    )}
                  </div>
                  <span className="pill pill-xs">{note.fileType || "Note"}</span>
                </div>

                {/* Title */}
                <h3
                  className="result-title"
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenStudy && onOpenStudy(note, "guide")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenStudy && onOpenStudy(note, "guide");
                    }
                  }}
                  title="Click to study this note"
                >
                  {note.title}
                </h3>

                {/* Match Snippet or Summary Preview */}
                <p className="result-snippet">
                  {item.snippet || note.summary || note.description || "No preview available."}
                </p>

                {/* Keyword Tags */}
                {note.keywords && note.keywords.length > 0 && (
                  <div className="result-tags-row">
                    {note.keywords.slice(0, 5).map((kw, idx) => (
                      <span key={idx} className="result-tag-chip">
                        #{kw}
                      </span>
                    ))}
                  </div>
                )}

                {/* Bottom Bar: Author info & Quick Study Actions */}
                <div className="result-card-bottom">
                  <div className="result-uploader-meta">
                    <span className="uploader-name">
                      Posted by @{note.uploader?.username || "peer"}
                    </span>
                    <span className="dot-divider">•</span>
                    <span className="note-date">
                      {new Date(note.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Actions Row */}
                  <div className="result-actions-row">
                    <button
                      type="button"
                      className={`like-action-btn ${isLiked ? "liked" : ""}`}
                      onClick={() => onToggleLike && onToggleLike(note._id)}
                      title={isLiked ? "Unlike" : "Like"}
                    >
                      {isLiked ? "❤️" : "🤍"} {note.likes?.length || 0}
                    </button>

                    <button
                      type="button"
                      className="primary-btn btn-xs"
                      onClick={() => onOpenStudy && onOpenStudy(note, "guide")}
                    >
                      📖 Study Guide
                    </button>

                    <button
                      type="button"
                      className="secondary-btn btn-xs"
                      onClick={() => onOpenStudy && onOpenStudy(note, "flashcards")}
                    >
                      🗂️ Flashcards
                    </button>

                    <button
                      type="button"
                      className="secondary-btn btn-xs"
                      onClick={() => {
                        if (onOpenQuiz) {
                          const qData =
                            note.practiceQuestions ||
                            (note.studyTools?.quiz?.length
                              ? { mcqs: note.studyTools.quiz, totalQuestions: note.studyTools.quiz.length, difficulty: "medium", types: ["mcq"] }
                              : null);
                          onOpenQuiz(note, qData);
                        } else if (onOpenStudy) {
                          onOpenStudy(note, "quiz");
                        }
                      }}
                    >
                      🎯 Quiz
                    </button>

                    <button
                      type="button"
                      className="secondary-btn btn-xs"
                      onClick={() => onOpenChat && onOpenChat(note)}
                    >
                      💬 Ask
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default SearchResultsView;
