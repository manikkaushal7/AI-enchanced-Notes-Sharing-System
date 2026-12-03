import { useState, useEffect } from "react";
import api from "../api/client";

const RelatedNotesSection = ({ noteId, onSelectNote, currentNoteTitle }) => {
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!noteId) return;

    let isMounted = true;
    const fetchRelated = async () => {
      setLoading(true);
      setError("");
      try {
        const { data } = await api.get(`/notes/${noteId}/related?limit=5`);
        if (isMounted) {
          setRelated(data.relatedNotes || []);
        }
      } catch (err) {
        if (isMounted) {
          console.error("Failed to load related notes:", err);
          setError("Could not load recommendations.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchRelated();

    return () => {
      isMounted = false;
    };
  }, [noteId]);

  if (loading) {
    return (
      <div className="related-notes-loading">
        <div className="related-spinner"></div>
        <span>Finding conceptually related notes...</span>
      </div>
    );
  }

  if (error) {
    return null; // Silently skip if error or not applicable
  }

  if (related.length === 0) {
    return (
      <div className="related-notes-empty">
        <p>No similar notes uploaded yet. Be the first to share another note on this subject!</p>
      </div>
    );
  }

  return (
    <div className="related-notes-container">
      <div className="related-notes-header">
        <div className="related-title-row">
          <span className="related-sparkle-icon">🔗</span>
          <h4>Related Notes & Concepts</h4>
          <span className="related-count-badge">{related.length} found</span>
        </div>
        <p className="related-sub-text">
          Explore peer notes that share concepts with <strong>{currentNoteTitle || "this note"}</strong>
        </p>
      </div>

      <div className="related-notes-grid">
        {related.map((item) => {
          const rNote = item.note;
          if (!rNote) return null;

          return (
            <div
              key={rNote._id}
              className="related-note-card"
              role="button"
              tabIndex={0}
              onClick={() => onSelectNote && onSelectNote(rNote)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectNote && onSelectNote(rNote);
                }
              }}
              title={`Open "${rNote.title}"`}
            >
              <div className="related-card-top">
                <span className="pill pill-xs">{rNote.fileType || "Note"}</span>
                {item.similarityScore > 0 && (
                  <span className="similarity-badge">
                    ✨ {item.similarityScore}% Similar
                  </span>
                )}
              </div>

              <h5 className="related-note-title">{rNote.title}</h5>

              {item.recommendationReason && (
                <p className="related-reason-text">
                  💡 {item.recommendationReason}
                </p>
              )}

              {item.sharedTopics && item.sharedTopics.length > 0 && (
                <div className="related-shared-tags">
                  {item.sharedTopics.map((topic, idx) => (
                    <span key={idx} className="shared-topic-chip">
                      #{topic}
                    </span>
                  ))}
                </div>
              )}

              <div className="related-card-footer">
                <span className="related-uploader">
                  By @{rNote.uploader?.username || "peer"}
                </span>
                <span className="related-open-link">Open Note →</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default RelatedNotesSection;
