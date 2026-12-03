import { useState, useEffect } from "react";
import api from "../api/client";
import PracticeQuizModal from "./PracticeQuizModal";
import RelatedNotesSection from "./RelatedNotesSection";

const formatDate = (value) =>
  new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });

const getFileUrl = (fileUrl) =>
  fileUrl ? `${import.meta.env.VITE_SERVER_URL || "http://localhost:5000"}${fileUrl}` : "";

const getAvatarUrl = (photoUrl) => getFileUrl(photoUrl);

const NoteCard = ({
  note,
  currentUserId,
  onToggleLike,
  onOpenChat,
  onOpenStudy,
  onOpenQuiz,
  onNoteUpdated
}) => {
  const [aiSectionOpen, setAiSectionOpen] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState("");

  // Phase 2: AI Practice & Quiz state
  const [practiceExpanded, setPracticeExpanded] = useState(false);
  const [practiceModalOpen, setPracticeModalOpen] = useState(false);
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const [questionsError, setQuestionsError] = useState("");
  const [showConfig, setShowConfig] = useState(false);
  const [localQuestions, setLocalQuestions] = useState(note.practiceQuestions || null);
  const [relatedOpen, setRelatedOpen] = useState(false);

  useEffect(() => {
    if (note.practiceQuestions) {
      setLocalQuestions(note.practiceQuestions);
    }
  }, [note.practiceQuestions]);

  const currentQuestions =
    localQuestions ||
    note.practiceQuestions ||
    (note.studyTools?.quiz?.length
      ? { mcqs: note.studyTools.quiz, totalQuestions: note.studyTools.quiz.length, difficulty: "medium", types: ["mcq"] }
      : null);

  const openQuizModal = (questionsOverride = null) => {
    const qPayload = questionsOverride || currentQuestions;
    if (onOpenQuiz) {
      onOpenQuiz(note, qPayload, () => {
        setPracticeExpanded(true);
        setShowConfig(true);
      });
    } else {
      setPracticeModalOpen(true);
    }
  };
  const hasExistingQuestions = Boolean(
    currentQuestions &&
    ((currentQuestions.mcqs && currentQuestions.mcqs.length > 0) ||
      (currentQuestions.shortAnswer && currentQuestions.shortAnswer.length > 0) ||
      (currentQuestions.longAnswer && currentQuestions.longAnswer.length > 0))
  );

  const [practiceDifficulty, setPracticeDifficulty] = useState(
    currentQuestions?.difficulty || "medium"
  );
  const [practiceCount, setPracticeCount] = useState(
    currentQuestions?.totalQuestions || 10
  );
  const [practiceTypes, setPracticeTypes] = useState(
    currentQuestions?.types?.length ? currentQuestions.types : ["mcq"]
  );

  const handleToggleType = (typeKey) => {
    setPracticeTypes((prev) => {
      if (prev.includes(typeKey)) {
        if (prev.length === 1) return prev;
        return prev.filter((t) => t !== typeKey);
      } else {
        return [...prev, typeKey];
      }
    });
  };

  const handleGenerateQuestions = async () => {
    if (isGeneratingQuestions) return;
    if (!practiceTypes.length) {
      setQuestionsError("Please select at least one question type (MCQs, Short Answer, or Long Answer).");
      return;
    }
    setIsGeneratingQuestions(true);
    setQuestionsError("");

    const mappedTypes = practiceTypes.map((t) => {
      if (t === "shortAnswer") return "short";
      if (t === "longAnswer") return "long";
      return t;
    });

    try {
      let response;
      try {
        response = await api.post(`/notes/${note._id}/generate-questions`, {
          difficulty: practiceDifficulty,
          numberOfQuestions: practiceCount,
          types: mappedTypes
        });
      } catch (_firstErr) {
        response = await api.post(`/ai/notes/${note._id}/generate-questions`, {
          difficulty: practiceDifficulty,
          numberOfQuestions: practiceCount,
          types: mappedTypes
        });
      }

      const generatedQuestions =
        response?.data?.practiceQuestions ||
        (response?.data?.mcqs || response?.data?.shortAnswer || response?.data?.longAnswer
          ? response.data
          : null);

      if (generatedQuestions) {
        setLocalQuestions(generatedQuestions);
      }

      if (response?.data && onNoteUpdated) {
        onNoteUpdated(response.data);
      }

      setShowConfig(false);
      openQuizModal(generatedQuestions);
    } catch (err) {
      console.error("AI Question generation error:", err);
      setQuestionsError(
        err.response?.data?.message ||
        "Could not generate practice questions. Ensure the note contains readable text."
      );
    } finally {
      setIsGeneratingQuestions(false);
    }
  };

  const likeCount = note.likes?.length || 0;
  const isLiked = note.likes?.some((id) => String(id) === String(currentUserId));

  const hasAIData = Boolean(
    note.aiProcessed ||
    note.quickSummary ||
    note.detailedSummary ||
    (note.keyPoints && note.keyPoints.length > 0) ||
    (note.importantDefinitions && note.importantDefinitions.length > 0) ||
    (note.importantTopics && note.importantTopics.length > 0) ||
    (note.formulas && note.formulas.length > 0) ||
    note.summary
  );

  const handleGenerateSummary = async () => {
    if (isSummarizing) return;
    setIsSummarizing(true);
    setSummaryError("");

    try {
      let response;
      try {
        response = await api.post(`/notes/${note._id}/ai-process`);
      } catch (_firstErr) {
        response = await api.post(`/ai/notes/${note._id}/summarize`);
      }

      if (response?.data && onNoteUpdated) {
        onNoteUpdated(response.data);
      }
      setAiSectionOpen(true);
    } catch (err) {
      console.error("AI Summary generation error:", err);
      setSummaryError(
        err.response?.data?.message ||
        "Could not generate AI summary. Ensure the note or PDF contains readable text."
      );
    } finally {
      setIsSummarizing(false);
    }
  };

  const fileBadgeClass = {
    pdf: "badge-pdf",
    text: "badge-text",
    assignment: "badge-assignment",
    image: "badge-image"
  }[note.fileType] || "";

  return (
    <article className="note-card">
      {/* Top Header */}
      <div className="note-top">
        <div>
          <div className="note-type-tag">{note.uploadMode === "quick" ? "⚡ Quick Post" : "Shared Note"}</div>
          <h3>{note.title}</h3>
        </div>
        <span className={`pill ${fileBadgeClass}`}>
          {note.fileType || "doc"}
        </span>
      </div>

      {/* Keywords Chips */}
      {note.keywords && note.keywords.length > 0 && (
        <div className="note-keywords-row">
          {note.keywords.slice(0, 5).map((keyword, idx) => (
            <span key={idx} className="keyword-chip">
              #{keyword}
            </span>
          ))}
        </div>
      )}

      {/* Description */}
      <p>{note.description || "No description provided."}</p>

      {/* Attached File Link */}
      {note.fileUrl && (
        <a className="file-link" href={getFileUrl(note.fileUrl)} target="_blank" rel="noreferrer">
          📎 View {note.originalName || "attached document"}
        </a>
      )}

      {/* =========================================================================
          PHASE 1: AI STUDY GUIDE ACCORDION
         ========================================================================= */}
      {hasAIData ? (
        <div className="ai-assistant-card">
          <div
            className="ai-assistant-header"
            role="button"
            tabIndex={0}
            onClick={() => setAiSectionOpen(!aiSectionOpen)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setAiSectionOpen(!aiSectionOpen);
              }
            }}
          >
            <div className="ai-assistant-title-group">
              <span>✨</span>
              <span>AI Study Summary</span>
              <span className="ai-ready-tag">Generated</span>
            </div>
            <span className="text-toggle-btn">
              {aiSectionOpen ? "▲ Hide" : "▼ View"}
            </span>
          </div>

          {aiSectionOpen && (
            <div className="ai-assistant-body">
              {/* Quick Summary */}
              {(note.quickSummary || (!note.detailedSummary && note.summary)) && (
                <div className="ai-sub-section">
                  <h4>📋 Quick Summary</h4>
                  <pre className="ai-pre-text">{note.quickSummary || note.summary}</pre>
                </div>
              )}

              {/* Detailed Summary */}
              {note.detailedSummary && (
                <div className="ai-sub-section">
                  <h4>📖 Detailed Summary</h4>
                  <pre className="ai-pre-text">{note.detailedSummary}</pre>
                </div>
              )}

              {/* Key Points */}
              {note.keyPoints && note.keyPoints.length > 0 && (
                <div className="ai-sub-section">
                  <h4>🎯 Key Takeaways</h4>
                  <ul className="ai-points-list">
                    {note.keyPoints.map((point, idx) => (
                      <li key={idx}>{point}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Important Definitions */}
              {note.importantDefinitions && note.importantDefinitions.length > 0 && (
                <div className="ai-sub-section">
                  <h4>📚 Definitions</h4>
                  <div className="ai-definitions-list">
                    {note.importantDefinitions.map((def, idx) => (
                      <div key={idx} className="definition-row">
                        <strong className="def-term">{def.term}</strong>
                        <span className="def-desc">{def.definition}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Formulas */}
              {note.formulas && note.formulas.length > 0 && (
                <div className="ai-sub-section">
                  <h4>📐 Formulas</h4>
                  <div className="ai-formulas-grid">
                    {note.formulas.map((formula, idx) => (
                      <div key={idx} className="formula-box">
                        <code>{formula}</code>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="ai-assistant-footer">
                <button
                  type="button"
                  className="secondary-btn btn-sm"
                  disabled={isSummarizing}
                  onClick={handleGenerateSummary}
                >
                  {isSummarizing ? "Updating..." : "🔄 Refresh Summary"}
                </button>
                {note.aiProcessedAt && (
                  <span className="ai-processed-date">
                    {new Date(note.aiProcessedAt).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ marginTop: "0.25rem" }}>
          <button
            type="button"
            className="secondary-btn btn-sm"
            style={{ width: "100%", justifyContent: "center" }}
            disabled={isSummarizing}
            onClick={handleGenerateSummary}
          >
            {isSummarizing ? "Analyzing note with AI..." : "✨ Generate AI Study Summary"}
          </button>
          {summaryError && <p className="status-error-inline" style={{ marginTop: "0.4rem" }}>{summaryError}</p>}
        </div>
      )}

      {/* =========================================================================
          PHASE 2: AI PRACTICE & QUIZ ACCORDION
         ========================================================================= */}
      <div className="ai-practice-card">
        <div
          className="ai-practice-header"
          role="button"
          tabIndex={0}
          onClick={() => setPracticeExpanded(!practiceExpanded)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setPracticeExpanded(!practiceExpanded);
            }
          }}
        >
          <div className="ai-practice-title-group">
            <span>🎯</span>
            <span>Practice Quiz</span>
            {hasExistingQuestions ? (
              <span className="practice-ready-tag">
                {currentQuestions.totalQuestions || (currentQuestions.mcqs?.length || 0)} Qs Ready
              </span>
            ) : (
              <span className="practice-new-tag">Available</span>
            )}
          </div>
          <span className="text-toggle-btn">
            {practiceExpanded ? "▲ Hide" : "▼ Configure"}
          </span>
        </div>

        {practiceExpanded && (
          <div className="ai-practice-body">
            {hasExistingQuestions && !showConfig ? (
              <div>
                <p style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginBottom: "0.65rem" }}>
                  Ready to test: <strong>{currentQuestions.difficulty?.toUpperCase()}</strong> difficulty with{" "}
                  <strong>{currentQuestions.mcqs?.length || 0} MCQs</strong>,{" "}
                  <strong>{currentQuestions.shortAnswer?.length || 0} Short</strong>, and{" "}
                  <strong>{currentQuestions.longAnswer?.length || 0} Long</strong> questions.
                </p>
                <div style={{ display: "flex", gap: "0.45rem" }}>
                  <button
                    type="button"
                    className="primary-btn btn-sm"
                    onClick={() => openQuizModal()}
                  >
                    ▶ Launch Quiz
                  </button>
                  <button
                    type="button"
                    className="secondary-btn btn-sm"
                    onClick={() => setShowConfig(true)}
                  >
                    ⚙️ Reconfigure
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
                {/* Difficulty Selector */}
                <div>
                  <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>
                    Difficulty:
                  </span>
                  <div style={{ display: "flex", gap: "0.35rem" }}>
                    {["easy", "medium", "hard"].map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        className={`chip-btn ${practiceDifficulty === diff ? "primary-btn" : ""}`}
                        style={{ padding: "0.25rem 0.65rem" }}
                        onClick={() => setPracticeDifficulty(diff)}
                        disabled={isGeneratingQuestions}
                      >
                        {diff.charAt(0).toUpperCase() + diff.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Question Count Selector */}
                <div>
                  <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>
                    Questions Count:
                  </span>
                  <div style={{ display: "flex", gap: "0.35rem" }}>
                    {[5, 10, 15, 20].map((num) => (
                      <button
                        key={num}
                        type="button"
                        className={`chip-btn ${practiceCount === num ? "primary-btn" : ""}`}
                        style={{ padding: "0.25rem 0.65rem" }}
                        onClick={() => setPracticeCount(num)}
                        disabled={isGeneratingQuestions}
                      >
                        {num} Qs
                      </button>
                    ))}
                  </div>
                </div>

                {/* Types Checklist */}
                <div>
                  <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>
                    Question Types:
                  </span>
                  <div style={{ display: "flex", gap: "0.75rem", fontSize: "0.8rem" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={practiceTypes.includes("mcq")}
                        onChange={() => handleToggleType("mcq")}
                        disabled={isGeneratingQuestions}
                        style={{ width: "auto" }}
                      />
                      <span>MCQs</span>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={practiceTypes.includes("shortAnswer")}
                        onChange={() => handleToggleType("shortAnswer")}
                        disabled={isGeneratingQuestions}
                        style={{ width: "auto" }}
                      />
                      <span>Short</span>
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "4px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={practiceTypes.includes("longAnswer")}
                        onChange={() => handleToggleType("longAnswer")}
                        disabled={isGeneratingQuestions}
                        style={{ width: "auto" }}
                      />
                      <span>Long</span>
                    </label>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "0.45rem", marginTop: "0.35rem" }}>
                  <button
                    type="button"
                    className="primary-btn btn-sm"
                    disabled={isGeneratingQuestions || practiceTypes.length === 0}
                    onClick={handleGenerateQuestions}
                  >
                    {isGeneratingQuestions ? "Generating Qs..." : "✨ Generate Questions"}
                  </button>
                  {hasExistingQuestions && showConfig && (
                    <button
                      type="button"
                      className="secondary-btn btn-sm"
                      disabled={isGeneratingQuestions}
                      onClick={() => setShowConfig(false)}
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {questionsError && <p className="status-error-inline">{questionsError}</p>}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action Footer - Knowt-Inspired Study Tools */}
      <div className="note-actions-container">
        <div className="note-primary-actions">
          <button
            className={`like-btn ${isLiked ? "liked" : ""}`}
            type="button"
            onClick={() => onToggleLike(note._id)}
            title={isLiked ? "Unlike note" : "Like note"}
          >
            {isLiked ? "❤️" : "🤍"} {likeCount || 0}
          </button>

          <button
            className="secondary-btn ai-action-btn"
            type="button"
            onClick={() => onOpenStudy && onOpenStudy(note, "guide")}
            title="Open comprehensive AI Study Guide"
          >
            📖 Study Guide
          </button>

          <button
            className="secondary-btn ai-action-btn"
            type="button"
            onClick={() => onOpenStudy && onOpenStudy(note, "flashcards")}
            title="Practice active-recall AI Flashcards"
          >
            🗂️ Flashcards
          </button>

          <button
            className="secondary-btn ai-action-btn"
            type="button"
            onClick={() => openQuizModal()}
            title="Take interactive practice quiz"
          >
            🎯 Quiz
          </button>

          <button
            className="secondary-btn ai-action-btn"
            type="button"
            onClick={() => onOpenChat && onOpenChat(note)}
            title="Chat with AI Tutor about this note"
          >
            💬 Ask Note
          </button>
        </div>

        {/* Secondary Study Utilities */}
        <div className="note-secondary-tools">
          <button
            className="study-tool-chip"
            type="button"
            onClick={() => onOpenStudy && onOpenStudy(note, "explain")}
            title="Get beginner-friendly simple explanations"
          >
            💡 Explain Simply
          </button>
          <button
            className="study-tool-chip"
            type="button"
            onClick={() => onOpenStudy && onOpenStudy(note, "revision")}
            title="5/15/30-minute quick cram sheet"
          >
            ⚡ Quick Revision
          </button>
          <button
            className="study-tool-chip"
            type="button"
            onClick={() => onOpenStudy && onOpenStudy(note, "smart")}
            title="Review weak topics and missed questions"
          >
            🧠 Smart Revision
          </button>
          <button
            className={`study-tool-chip ${relatedOpen ? "active" : ""}`}
            type="button"
            onClick={() => setRelatedOpen(!relatedOpen)}
            title="Explore peer notes covering related concepts"
          >
            🔗 Related Notes
          </button>
        </div>

        {/* Phase 6: Related Notes Recommendations */}
        {relatedOpen && (
          <RelatedNotesSection
            noteId={note._id}
            currentNoteTitle={note.title}
            onSelectNote={(selectedNote) => onOpenStudy && onOpenStudy(selectedNote, "guide")}
          />
        )}
      </div>

      {/* Author & Date Metadata */}
      <div className="note-meta">
        <div className="note-uploader">
          {note.uploader?.photoUrl ? (
            <img
              className="avatar avatar-xs"
              src={getAvatarUrl(note.uploader.photoUrl)}
              alt={note.uploader.fullName}
            />
          ) : (
            <span className="avatar avatar-xs avatar-fallback">
              {(note.uploader?.fullName || note.uploader?.username || "U").charAt(0).toUpperCase()}
            </span>
          )}
          <span>@{note.uploader?.username || "anonymous"}</span>
        </div>
        <span>{formatDate(note.createdAt)}</span>
      </div>

      {/* Active Quiz Runner Modal */}
      {practiceModalOpen && (
        <PracticeQuizModal
          note={note}
          questionsData={currentQuestions}
          onClose={() => setPracticeModalOpen(false)}
          onNoteUpdated={onNoteUpdated}
          onReconfigure={() => {
            setPracticeModalOpen(false);
            setPracticeExpanded(true);
            setShowConfig(true);
          }}
        />
      )}
    </article>
  );
};

export default NoteCard;
