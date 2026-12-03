import { useState, useEffect, useCallback, useMemo } from "react";
import api from "../api/client";
import RelatedNotesSection from "./RelatedNotesSection";

const StudyModal = ({ note, onClose, initialTab = "guide", onOpenChat, onNoteUpdated }) => {
  const [activeTab, setActiveTab] = useState(initialTab);

  // ---------------------------------------------------------------------------
  // Phase 4: Feature 1 - Explain Simply State
  // ---------------------------------------------------------------------------
  const [explainTopic, setExplainTopic] = useState("");
  const [explainLevel, setExplainLevel] = useState("Beginner"); // "Beginner" | "Intermediate" | "Exam-focused"
  const [explainSnippet, setExplainSnippet] = useState("");
  const [explanation, setExplanation] = useState(null);
  const [isExplaining, setIsExplaining] = useState(false);
  const [explainError, setExplainError] = useState("");

  // ---------------------------------------------------------------------------
  // Phase 4: Feature 2 - AI Study Guide State
  // ---------------------------------------------------------------------------
  const [studyGuide, setStudyGuide] = useState(note?.studyGuide || null);
  const [guideLoading, setGuideLoading] = useState(false);
  const [guideRefreshing, setGuideRefreshing] = useState(false);
  const [guideError, setGuideError] = useState("");
  const [checkedChecklist, setCheckedChecklist] = useState(() => {
    try {
      const saved = localStorage.getItem(`study_checklist_${note?._id}`);
      return saved ? JSON.parse(saved) : {};
    } catch (_e) {
      return {};
    }
  });

  // ---------------------------------------------------------------------------
  // Phase 4: Feature 3 - Quick Revision State
  // ---------------------------------------------------------------------------
  const [revisionDuration, setRevisionDuration] = useState("15min"); // "5min" | "15min" | "30min"
  const [quickRevisions, setQuickRevisions] = useState(() => {
    if (note?.quickRevisions) {
      if (note.quickRevisions instanceof Map) {
        return Object.fromEntries(note.quickRevisions);
      }
      return note.quickRevisions;
    }
    return {};
  });
  const [revisionLoading, setRevisionLoading] = useState(false);
  const [revisionRefreshing, setRevisionRefreshing] = useState(false);
  const [revisionError, setRevisionError] = useState("");
  const [copySuccess, setCopySuccess] = useState(false);

  // ---------------------------------------------------------------------------
  // Phase 5: AI Flashcards & Interactive Study State
  // ---------------------------------------------------------------------------
  const [flashcards, setFlashcards] = useState(note?.studyTools?.flashcards || []);
  const [cardCountSelect, setCardCountSelect] = useState(10);
  const [cardTopicFilter, setCardTopicFilter] = useState("");
  const [flashcardsLoading, setFlashcardsLoading] = useState(false);
  const [flashcardsError, setFlashcardsError] = useState("");
  const [saveFlashcardMsg, setSaveFlashcardMsg] = useState("");
  const [isSavingFlashcards, setIsSavingFlashcards] = useState(false);

  // Study Session Controls
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);
  const [reviewFilterMode, setReviewFilterMode] = useState("all"); // "all" | "need_practice"
  const [isSessionFinished, setIsSessionFinished] = useState(false);

  // Review Statuses: { [cardQuestion]: "know" | "need_practice" }
  const [cardRatings, setCardRatings] = useState(() => {
    try {
      const saved = localStorage.getItem(`study_flashcards_${note?._id}`);
      return saved ? JSON.parse(saved) : {};
    } catch (_e) {
      return {};
    }
  });

  // ---------------------------------------------------------------------------
  // Embedded Quiz State
  // ---------------------------------------------------------------------------
  const rawQuizList = useMemo(() => {
    return (
      (Array.isArray(note?.practiceQuestions?.mcqs) && note.practiceQuestions.mcqs.length > 0
        ? note.practiceQuestions.mcqs
        : Array.isArray(note?.studyTools?.quiz) && note.studyTools.quiz.length > 0
        ? note.studyTools.quiz
        : [])
    );
  }, [note]);

  const [quizQuestions, setQuizQuestions] = useState(rawQuizList);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [currentQuizIndex, setCurrentQuizIndex] = useState(0);
  const [isGeneratingTabQuiz, setIsGeneratingTabQuiz] = useState(false);
  const [tabQuizError, setTabQuizError] = useState("");

  useEffect(() => {
    setQuizQuestions(rawQuizList);
  }, [rawQuizList]);

  const handleGenerateTabQuiz = async () => {
    if (isGeneratingTabQuiz || !note?._id) return;
    setIsGeneratingTabQuiz(true);
    setTabQuizError("");
    try {
      let response;
      try {
        response = await api.post(`/notes/${note._id}/generate-questions`, {
          difficulty: "medium",
          numberOfQuestions: 10,
          types: ["mcq"]
        });
      } catch (_e1) {
        response = await api.post(`/ai/notes/${note._id}/generate-questions`, {
          difficulty: "medium",
          numberOfQuestions: 10,
          types: ["mcq"]
        });
      }
      const questions =
        response?.data?.practiceQuestions?.mcqs ||
        (Array.isArray(response?.data?.mcqs) ? response.data.mcqs : null);
      if (questions && questions.length > 0) {
        setQuizQuestions(questions);
        setCurrentQuizIndex(0);
        setQuizAnswers({});
        if (onNoteUpdated && response?.data) {
          onNoteUpdated(response.data);
        }
      } else {
        throw new Error("No quiz questions generated.");
      }
    } catch (err) {
      console.error("Tab quiz error:", err);
      setTabQuizError(err.response?.data?.message || "Failed to generate quiz questions.");
    } finally {
      setIsGeneratingTabQuiz(false);
    }
  };

  // Candidate topic suggestions from note metadata
  const candidateTopics = useMemo(() => {
    return [
      ...(Array.isArray(note?.importantTopics) ? note.importantTopics : []),
      ...(Array.isArray(note?.keywords) ? note.keywords : []),
      ...(Array.isArray(note?.keyPoints) ? note.keyPoints.slice(0, 3) : [])
    ]
      .map((t) => (typeof t === "string" ? t.trim() : ""))
      .filter((t, idx, arr) => t && t.length > 2 && t.length < 50 && arr.indexOf(t) === idx)
      .slice(0, 6);
  }, [note]);

  // Read saved quiz performance for Smart Revision
  const savedQuizReview = useMemo(() => {
    try {
      const data = localStorage.getItem(`quiz_review_${note?._id}`);
      return data ? JSON.parse(data) : null;
    } catch (_e) {
      return null;
    }
  }, [note?._id, activeTab]);

  // Compute smart revision weak topics from flashcards + quiz
  const smartRevisionData = useMemo(() => {
    const weakTopicsMap = new Map();

    // 1. Weak topics from flashcards rated "need_practice"
    flashcards.forEach((card) => {
      const rating = cardRatings[card.question];
      if (rating === "need_practice") {
        const topic = card.topic || note?.title || "Key Concept";
        if (!weakTopicsMap.has(topic)) {
          weakTopicsMap.set(topic, {
            topic,
            source: "flashcard",
            count: 1,
            cards: [card],
            questions: []
          });
        } else {
          const item = weakTopicsMap.get(topic);
          item.count++;
          item.cards.push(card);
        }
      }
    });

    // 2. Weak topics from saved quiz mistakes
    if (savedQuizReview?.incorrectQuestions) {
      savedQuizReview.incorrectQuestions.forEach((q) => {
        const topic = q.topic || note?.title || "Key Concept";
        if (!weakTopicsMap.has(topic)) {
          weakTopicsMap.set(topic, {
            topic,
            source: "quiz",
            count: 1,
            cards: [],
            questions: [q]
          });
        } else {
          const item = weakTopicsMap.get(topic);
          item.count++;
          item.questions.push(q);
        }
      });
    }

    return Array.from(weakTopicsMap.values());
  }, [flashcards, cardRatings, savedQuizReview, note?.title]);

  // Filter and display cards based on mode and shuffle
  const activeDeck = useMemo(() => {
    let cards = [...flashcards];
    if (reviewFilterMode === "need_practice") {
      cards = cards.filter((c) => cardRatings[c.question] === "need_practice");
    }
    if (isShuffled) {
      // Deterministic shuffle view without mutating original flashcards
      cards = [...cards].sort((a, b) => (a.question || "").localeCompare(b.question || "") * -1);
    }
    return cards;
  }, [flashcards, reviewFilterMode, isShuffled, cardRatings]);

  // ---------------------------------------------------------------------------
  // Handlers: Fetch / Generate
  // ---------------------------------------------------------------------------

  const handleExplainSimply = async (e) => {
    if (e) e.preventDefault();
    const topicToExplain = explainTopic.trim() || note?.title || "Key Concept";
    setIsExplaining(true);
    setExplainError("");

    try {
      let response;
      try {
        response = await api.post(`/notes/${note._id}/explain`, {
          topic: topicToExplain,
          level: explainLevel,
          textSnippet: explainSnippet.trim()
        });
      } catch (_firstErr) {
        response = await api.post(`/ai/notes/${note._id}/explain`, {
          topic: topicToExplain,
          level: explainLevel,
          textSnippet: explainSnippet.trim()
        });
      }

      if (response?.data?.explanation) {
        setExplanation(response.data.explanation);
      } else {
        throw new Error("Received empty explanation response.");
      }
    } catch (err) {
      console.error("Explain simply error:", err);
      setExplainError(
        err.response?.data?.message || "Failed to generate explanation. Please try again."
      );
    } finally {
      setIsExplaining(false);
    }
  };

  const fetchStudyGuide = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setGuideRefreshing(true);
      else setGuideLoading(true);
      setGuideError("");

      try {
        const endpoint = `/notes/${note._id}/study-guide${forceRefresh ? "?refresh=true" : ""}`;
        let response;
        try {
          response = await api.get(endpoint);
        } catch (_firstErr) {
          response = await api.get(
            `/ai/notes/${note._id}/study-guide${forceRefresh ? "?refresh=true" : ""}`
          );
        }

        if (response?.data?.studyGuide) {
          setStudyGuide(response.data.studyGuide);
          if (onNoteUpdated && response.data) {
            onNoteUpdated({ ...note, studyGuide: response.data.studyGuide });
          }
        }
      } catch (err) {
        console.error("Study guide error:", err);
        setGuideError(err.response?.data?.message || "Failed to load study guide.");
      } finally {
        setGuideLoading(false);
        setGuideRefreshing(false);
      }
    },
    [note, onNoteUpdated]
  );

  const fetchQuickRevision = useCallback(
    async (duration = revisionDuration, forceRefresh = false) => {
      if (forceRefresh) setRevisionRefreshing(true);
      else setRevisionLoading(true);
      setRevisionError("");

      try {
        const query = `duration=${duration}${forceRefresh ? "&refresh=true" : ""}`;
        let response;
        try {
          response = await api.get(`/notes/${note._id}/quick-revision?${query}`);
        } catch (_firstErr) {
          response = await api.get(`/ai/notes/${note._id}/quick-revision?${query}`);
        }

        if (response?.data?.quickRevision) {
          setQuickRevisions((prev) => ({
            ...prev,
            [duration]: response.data.quickRevision
          }));
        }
      } catch (err) {
        console.error("Quick revision error:", err);
        setRevisionError(err.response?.data?.message || "Failed to load quick revision.");
      } finally {
        setRevisionLoading(false);
        setRevisionRefreshing(false);
      }
    },
    [note._id, revisionDuration]
  );

  const fetchOrGenerateFlashcards = useCallback(
    async (forceRefresh = false) => {
      setFlashcardsLoading(true);
      setFlashcardsError("");
      setSaveFlashcardMsg("");

      try {
        const query = `count=${cardCountSelect}&topic=${encodeURIComponent(cardTopicFilter)}${
          forceRefresh ? "&refresh=true" : ""
        }`;
        let response;
        try {
          response = await api.post(`/notes/${note._id}/flashcards?${query}`, {
            count: cardCountSelect,
            topic: cardTopicFilter,
            forceRefresh
          });
        } catch (_firstErr) {
          try {
            response = await api.get(`/notes/${note._id}/flashcards?${query}`);
          } catch (_secErr) {
            response = await api.get(`/ai/notes/${note._id}/study${forceRefresh ? "?refresh=true" : ""}`);
          }
        }

        const cards =
          response?.data?.flashcards ||
          response?.data?.studyTools?.flashcards ||
          [];

        if (Array.isArray(cards) && cards.length > 0) {
          setFlashcards(cards);
          setCurrentCardIndex(0);
          setIsFlipped(false);
          setIsSessionFinished(false);
        } else {
          throw new Error("No flashcards could be generated from this note.");
        }
      } catch (err) {
        console.error("Flashcard generation error:", err);
        setFlashcardsError(
          err.response?.data?.message || "Failed to generate flashcards. Ensure note has readable text."
        );
      } finally {
        setFlashcardsLoading(false);
      }
    },
    [note._id, cardCountSelect, cardTopicFilter]
  );

  const handleSaveFlashcardsToNote = async () => {
    if (!flashcards.length || isSavingFlashcards) return;
    setIsSavingFlashcards(true);
    setSaveFlashcardMsg("");

    try {
      let response;
      try {
        response = await api.post(`/notes/${note._id}/flashcards/save`, {
          flashcards
        });
      } catch (_firstErr) {
        response = await api.post(`/ai/notes/${note._id}/flashcards/save`, {
          flashcards
        });
      }

      setSaveFlashcardMsg("✓ Flashcards saved to note!");
      if (onNoteUpdated && response?.data) {
        onNoteUpdated({
          ...note,
          studyTools: {
            ...(note.studyTools || {}),
            flashcards: response.data.flashcards || flashcards
          }
        });
      }
      setTimeout(() => setSaveFlashcardMsg(""), 3000);
    } catch (err) {
      console.error("Save flashcards error:", err);
      setSaveFlashcardMsg("Failed to save set to server.");
    } finally {
      setIsSavingFlashcards(false);
    }
  };

  // Lazy loading tab data
  useEffect(() => {
    if (activeTab === "guide" && !studyGuide && !guideLoading) {
      fetchStudyGuide(false);
    } else if (activeTab === "revision" && !quickRevisions[revisionDuration] && !revisionLoading) {
      fetchQuickRevision(revisionDuration, false);
    } else if (activeTab === "flashcards" && flashcards.length === 0 && !flashcardsLoading) {
      fetchOrGenerateFlashcards(false);
    }
  }, [
    activeTab,
    studyGuide,
    guideLoading,
    quickRevisions,
    revisionDuration,
    revisionLoading,
    flashcards.length,
    flashcardsLoading,
    fetchStudyGuide,
    fetchQuickRevision,
    fetchOrGenerateFlashcards
  ]);

  // Rate current card as "know" or "need_practice"
  const handleRateCard = (rating) => {
    if (!activeDeck.length) return;
    const currentCard = activeDeck[currentCardIndex];
    if (!currentCard) return;

    setCardRatings((prev) => {
      const updated = { ...prev, [currentCard.question]: rating };
      try {
        localStorage.setItem(`study_flashcards_${note._id}`, JSON.stringify(updated));
      } catch (_e) {}
      return updated;
    });

    // Advance to next card or finish session
    if (currentCardIndex < activeDeck.length - 1) {
      setIsFlipped(false);
      setCurrentCardIndex((prev) => prev + 1);
    } else {
      setIsSessionFinished(true);
    }
  };

  // Reset / restart flashcard session
  const handleRestartDeck = (onlyNeedPractice = false) => {
    if (onlyNeedPractice) {
      setReviewFilterMode("need_practice");
    } else {
      setReviewFilterMode("all");
    }
    setCurrentCardIndex(0);
    setIsFlipped(false);
    setIsSessionFinished(false);
  };

  // Keyboard navigation for active flashcard player
  useEffect(() => {
    if (activeTab !== "flashcards" || isSessionFinished || !activeDeck.length) return;

    const handleKeyDown = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;

      if (e.code === "Space") {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (currentCardIndex < activeDeck.length - 1) {
          setIsFlipped(false);
          setCurrentCardIndex((prev) => prev + 1);
        } else {
          setIsSessionFinished(true);
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (currentCardIndex > 0) {
          setIsFlipped(false);
          setCurrentCardIndex((prev) => prev - 1);
        }
      } else if (e.key === "1") {
        e.preventDefault();
        handleRateCard("need_practice");
      } else if (e.key === "2") {
        e.preventDefault();
        handleRateCard("know");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeTab, isSessionFinished, activeDeck, currentCardIndex]);

  // Copy quick revision to clipboard
  const handleCopyRevision = () => {
    const rev = quickRevisions[revisionDuration];
    if (!rev) return;

    let text = `# ${rev.headline || "Quick Revision Sheet"}\nDuration: ${rev.duration}\nNote: ${note.title}\n\n`;
    if (rev.mustKnowPoints?.length) {
      text += `## Must-Know Points\n${rev.mustKnowPoints.map((p) => `- ${p}`).join("\n")}\n\n`;
    }
    if (rev.formulasAndRules?.length) {
      text += `## Formulas & Core Rules\n${rev.formulasAndRules.map((f) => `- ${f}`).join("\n")}\n\n`;
    }
    if (rev.quickComparisons?.length) {
      text += `## Key Distinctions\n${rev.quickComparisons
        .map((c) => `- **${c.conceptA} vs ${c.conceptB}**: ${c.distinction}`)
        .join("\n")}\n\n`;
    }
    if (rev.commonMistakes?.length) {
      text += `## Common Mistakes to Avoid\n${rev.commonMistakes.map((m) => `- ⚠️ ${m}`).join("\n")}\n\n`;
    }
    if (rev.lastMinuteTips?.length) {
      text += `## Last-Minute Exam Tips\n${rev.lastMinuteTips.map((t) => `- 💡 ${t}`).join("\n")}\n\n`;
    }

    navigator.clipboard.writeText(text);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2400);
  };

  // Checklist calculations
  const totalChecklistItems = studyGuide?.revisionChecklist?.length || 0;
  const completedChecklistItems = Object.keys(checkedChecklist).filter(
    (k) => checkedChecklist[k] && Number(k) < totalChecklistItems
  ).length;
  const checklistPercentage =
    totalChecklistItems > 0
      ? Math.round((completedChecklistItems / totalChecklistItems) * 100)
      : 0;

  const currentRevision = quickRevisions[revisionDuration];
  const currentCard = activeDeck[currentCardIndex];

  // Session summary stats
  const masteredCount = flashcards.filter((c) => cardRatings[c.question] === "know").length;
  const needPracticeCount = flashcards.filter(
    (c) => cardRatings[c.question] === "need_practice"
  ).length;
  const masteryPercentage = flashcards.length
    ? Math.round((masteredCount / flashcards.length) * 100)
    : 0;

  return (
    <div className="modal-overlay" role="presentation" onClick={onClose}>
      <section
        className="panel ai-modal study-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Study Workspace for ${note.title}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="panel-heading study-modal-header">
          <div>
            <div className="study-header-tags">
              <span className="ai-badge">🎓 AI Study Workspace</span>
              <span className="note-title-badge">{note.title}</span>
            </div>
            <h2>Knowt-Inspired Study Hub</h2>
          </div>
          <div className="modal-top-actions">
            {activeTab === "guide" && (
              <button
                className="secondary-btn btn-sm"
                type="button"
                disabled={guideLoading || guideRefreshing}
                onClick={() => fetchStudyGuide(true)}
              >
                {guideRefreshing ? "Refreshing..." : "🔄 Regenerate Guide"}
              </button>
            )}
            {activeTab === "revision" && (
              <button
                className="secondary-btn btn-sm"
                type="button"
                disabled={revisionLoading || revisionRefreshing}
                onClick={() => fetchQuickRevision(revisionDuration, true)}
              >
                {revisionRefreshing ? "Refreshing..." : "🔄 Regenerate Sheet"}
              </button>
            )}
            {activeTab === "flashcards" && (
              <button
                className="secondary-btn btn-sm"
                type="button"
                disabled={flashcardsLoading}
                onClick={() => fetchOrGenerateFlashcards(true)}
              >
                {flashcardsLoading ? "Generating..." : "🔄 Regenerate Cards"}
              </button>
            )}
            <button className="secondary-btn btn-sm" type="button" onClick={onClose}>
              ✕ Close
            </button>
          </div>
        </div>

        {/* Knowt-Inspired Study Navigation Bar */}
        <div className="study-tab-bar">
          <button
            type="button"
            className={`study-tab-btn ${activeTab === "guide" ? "active" : ""}`}
            onClick={() => setActiveTab("guide")}
          >
            📖 Study Guide
          </button>
          <button
            type="button"
            className={`study-tab-btn ${activeTab === "explain" ? "active" : ""}`}
            onClick={() => setActiveTab("explain")}
          >
            💡 Explain Simply
          </button>
          <button
            type="button"
            className={`study-tab-btn ${activeTab === "revision" ? "active" : ""}`}
            onClick={() => setActiveTab("revision")}
          >
            ⚡ Quick Revision
          </button>
          <button
            type="button"
            className={`study-tab-btn ${activeTab === "flashcards" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("flashcards");
              setIsSessionFinished(false);
            }}
          >
            🗂️ Flashcards {flashcards.length ? `(${flashcards.length})` : ""}
          </button>
          <button
            type="button"
            className={`study-tab-btn ${activeTab === "smart" ? "active" : ""}`}
            onClick={() => setActiveTab("smart")}
          >
            🧠 Smart Revision {smartRevisionData.length ? `(${smartRevisionData.length})` : ""}
          </button>
          <button
            type="button"
            className={`study-tab-btn ${activeTab === "quiz" ? "active" : ""}`}
            onClick={() => setActiveTab("quiz")}
          >
            🎯 Quiz {quizQuestions.length ? `(${quizQuestions.length})` : ""}
          </button>
          <button
            type="button"
            className={`study-tab-btn ${activeTab === "summary" ? "active" : ""}`}
            onClick={() => setActiveTab("summary")}
          >
            📋 AI Summary
          </button>
          <button
            type="button"
            className={`study-tab-btn ${activeTab === "original" ? "active" : ""}`}
            onClick={() => setActiveTab("original")}
          >
            📄 Original Note
          </button>
          <button
            type="button"
            className={`study-tab-btn ${activeTab === "related" ? "active" : ""}`}
            onClick={() => setActiveTab("related")}
          >
            🔗 Related Notes
          </button>
        </div>

        {/* Main Content Body */}
        <div className="study-modal-body">
          {/* ================================================================= */}
          {/* TAB 1: AI STUDY GUIDE */}
          {/* ================================================================= */}
          {activeTab === "guide" && (
            <div className="guide-container">
              {guideLoading && (
                <div className="study-loading-state">
                  <div className="study-spinner"></div>
                  <h3>Formulating AI Study Guide...</h3>
                  <p>Synthesizing topics, definitions, exam questions, and checklists from your note.</p>
                </div>
              )}

              {guideError && !guideLoading && (
                <div className="study-error-state">
                  <p>{guideError}</p>
                  <button className="primary-btn btn-sm" type="button" onClick={() => fetchStudyGuide(false)}>
                    Try Again
                  </button>
                </div>
              )}

              {studyGuide && !guideLoading && (
                <div className="study-guide-content">
                  {/* Progress Tracker */}
                  {totalChecklistItems > 0 && (
                    <div className="checklist-progress-card">
                      <div className="progress-header">
                        <div>
                          <span className="progress-badge">Study Checklist Progress</span>
                          <h4>Revision Completion</h4>
                        </div>
                        <div className="progress-stats">
                          <strong>{completedChecklistItems}</strong> / <strong>{totalChecklistItems}</strong> topics mastered ({checklistPercentage}%)
                        </div>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${checklistPercentage}%` }}></div>
                      </div>
                    </div>
                  )}

                  {/* Overview */}
                  {studyGuide.overview && (
                    <div className="guide-card">
                      <h3 className="guide-card-title">📖 Subject Overview</h3>
                      <p className="guide-overview-text">{studyGuide.overview}</p>
                    </div>
                  )}

                  {/* Learning Objectives */}
                  {Array.isArray(studyGuide.learningObjectives) && studyGuide.learningObjectives.length > 0 && (
                    <div className="guide-card">
                      <h3 className="guide-card-title">🎯 Learning Objectives</h3>
                      <ul className="learning-objectives-list">
                        {studyGuide.learningObjectives.map((obj, i) => (
                          <li key={i}>
                            <span className="check-bullet">✓</span>
                            <span>{obj}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Revision Order */}
                  {Array.isArray(studyGuide.revisionOrder) && studyGuide.revisionOrder.length > 0 && (
                    <div className="guide-card">
                      <h3 className="guide-card-title">🗺️ Recommended Revision Order</h3>
                      <div className="revision-order-track">
                        {studyGuide.revisionOrder.map((step, i) => (
                          <div key={i} className="revision-step-pill">
                            <span className="step-pill-number">{i + 1}</span>
                            <span>{step.replace(/^\d+[\.\)]\s*/, "")}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Main Topics */}
                  {Array.isArray(studyGuide.mainTopics) && studyGuide.mainTopics.length > 0 && (
                    <div className="guide-card">
                      <h3 className="guide-card-title">📚 Topic-Wise Breakdown</h3>
                      <div className="main-topics-grid">
                        {studyGuide.mainTopics.map((topicItem, i) => (
                          <div key={i} className="main-topic-item">
                            <h4>{topicItem.topic}</h4>
                            {topicItem.summary && <p className="topic-summary">{topicItem.summary}</p>}
                            {Array.isArray(topicItem.keyPoints) && topicItem.keyPoints.length > 0 && (
                              <ul className="topic-points">
                                {topicItem.keyPoints.map((pt, pIdx) => (
                                  <li key={pIdx}>{pt}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Important Definitions */}
                  {Array.isArray(studyGuide.importantConcepts) && studyGuide.importantConcepts.length > 0 && (
                    <div className="guide-card">
                      <h3 className="guide-card-title">💡 Important Concepts & Definitions</h3>
                      <div className="concepts-grid">
                        {studyGuide.importantConcepts.map((c, i) => (
                          <div key={i} className="concept-card">
                            <strong>{c.concept}</strong>
                            <p>{c.explanation}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Formulas */}
                  {Array.isArray(studyGuide.formulas) && studyGuide.formulas.length > 0 && (
                    <div className="guide-card">
                      <h3 className="guide-card-title">📐 Key Formulas & Equations</h3>
                      <div className="formulas-grid">
                        {studyGuide.formulas.map((form, i) => (
                          <div key={i} className="formula-card">
                            <div className="formula-math">{form.formula}</div>
                            {form.explanation && <p className="formula-desc">{form.explanation}</p>}
                            {form.variables && (
                              <div className="formula-vars">
                                <strong>Variables:</strong> {form.variables}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Comparisons */}
                  {Array.isArray(studyGuide.comparisons) && studyGuide.comparisons.length > 0 && (
                    <div className="guide-card">
                      <h3 className="guide-card-title">⚖️ Key Comparisons & Distinctions</h3>
                      <div className="comparisons-list">
                        {studyGuide.comparisons.map((comp, i) => (
                          <div key={i} className="comparison-card">
                            <div className="comp-header">
                              <span className="comp-tag">{comp.conceptA}</span>
                              <span className="comp-vs">VS</span>
                              <span className="comp-tag">{comp.conceptB}</span>
                            </div>
                            <p className="comp-body">{comp.distinction}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Examples */}
                  {Array.isArray(studyGuide.examples) && studyGuide.examples.length > 0 && (
                    <div className="guide-card">
                      <h3 className="guide-card-title">🧪 Helpful Examples</h3>
                      <ul className="examples-list">
                        {studyGuide.examples.map((ex, i) => (
                          <li key={i}>
                            <span className="ex-icon">📌</span>
                            <span>{ex}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Facts to Memorize */}
                  {Array.isArray(studyGuide.keyFacts) && studyGuide.keyFacts.length > 0 && (
                    <div className="guide-card">
                      <h3 className="guide-card-title">🧠 Facts & Rules to Memorize</h3>
                      <ul className="facts-list">
                        {studyGuide.keyFacts.map((fact, i) => (
                          <li key={i}>{fact}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Self-Assessment Questions */}
                  {Array.isArray(studyGuide.selfAssessmentQuestions) &&
                    studyGuide.selfAssessmentQuestions.length > 0 && (
                      <div className="guide-card">
                        <h3 className="guide-card-title">❓ Exam-Oriented Practice Questions</h3>
                        <ol className="self-test-list">
                          {studyGuide.selfAssessmentQuestions.map((q, i) => (
                            <li key={i}>{q}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                  {/* Interactive Checklist */}
                  {Array.isArray(studyGuide.revisionChecklist) &&
                    studyGuide.revisionChecklist.length > 0 && (
                      <div className="guide-card checklist-card">
                        <h3 className="guide-card-title">☑️ Final Revision Checklist</h3>
                        <div className="checklist-items-list">
                          {studyGuide.revisionChecklist.map((item, i) => {
                            const isChecked = Boolean(checkedChecklist[i]);
                            return (
                              <label key={i} className={`checklist-item ${isChecked ? "checked" : ""}`}>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setCheckedChecklist((prev) => {
                                      const updated = { ...prev, [i]: !prev[i] };
                                      try {
                                        localStorage.setItem(
                                          `study_checklist_${note._id}`,
                                          JSON.stringify(updated)
                                        );
                                      } catch (_e) {}
                                      return updated;
                                    });
                                  }}
                                />
                                <span className="checklist-text">{item}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: EXPLAIN SIMPLY */}
          {/* ================================================================= */}
          {activeTab === "explain" && (
            <div className="explain-container">
              <div className="explain-form-card">
                <div className="explain-form-header">
                  <h3>Break Down Difficult Concepts</h3>
                  <p>Choose a topic from your notes, enter a concept, and get a beginner-friendly explanation.</p>
                </div>

                {candidateTopics.length > 0 && (
                  <div className="explain-chips-section">
                    <span className="explain-chips-label">Topics from note:</span>
                    <div className="explain-chips-list">
                      {candidateTopics.map((topic, i) => (
                        <button
                          key={i}
                          type="button"
                          className={`chip-btn ${explainTopic === topic ? "primary-btn" : ""}`}
                          onClick={() => setExplainTopic(topic)}
                        >
                          {topic}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleExplainSimply} className="explain-inputs-grid">
                  <div>
                    <label className="field-label">Concept / Term to Explain</label>
                    <input
                      type="text"
                      className="text-input"
                      placeholder="e.g. Process Scheduling, Memory Paging, Deadlock..."
                      value={explainTopic}
                      onChange={(e) => setExplainTopic(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="field-label">Explanation Level</label>
                    <div className="level-selector-row">
                      {[
                        { key: "Beginner", label: "🌱 Beginner", desc: "Everyday analogies & simple words" },
                        { key: "Intermediate", label: "📘 Intermediate", desc: "Balanced academic depth" },
                        { key: "Exam-focused", label: "🎯 Exam-focused", desc: "High-yield scoring points" }
                      ].map((lvl) => (
                        <button
                          key={lvl.key}
                          type="button"
                          className={`level-btn ${explainLevel === lvl.key ? "active" : ""}`}
                          onClick={() => setExplainLevel(lvl.key)}
                        >
                          <span className="level-title">{lvl.label}</span>
                          <span className="level-desc">{lvl.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="field-label">Optional: Reference Excerpt</label>
                    <textarea
                      rows={2}
                      className="text-input"
                      placeholder="Paste specific paragraph or excerpt if helpful..."
                      value={explainSnippet}
                      onChange={(e) => setExplainSnippet(e.target.value)}
                    />
                  </div>

                  <div className="explain-actions-row">
                    <button
                      type="submit"
                      className="primary-btn"
                      disabled={isExplaining || (!explainTopic.trim() && !explainSnippet.trim())}
                    >
                      {isExplaining ? "✨ Explaining Concept..." : "💡 Explain Simply"}
                    </button>
                    {explanation && (
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => {
                          setExplanation(null);
                          setExplainTopic("");
                          setExplainSnippet("");
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </form>

                {explainError && <div className="status-error-inline">{explainError}</div>}
              </div>

              {isExplaining && (
                <div className="study-loading-state">
                  <div className="study-spinner"></div>
                  <h3>Formulating {explainLevel} Explanation...</h3>
                  <p>Grounding explanation in your note content and drafting relatable everyday analogies.</p>
                </div>
              )}

              {explanation && !isExplaining && (
                <div className="explanation-result-card">
                  <div className="explanation-header-banner">
                    <div>
                      <span className="card-side-tag">Concept Breakdown</span>
                      <h2>{explanation.topic}</h2>
                      <span className="level-badge">{explanation.level} Level</span>
                    </div>

                    <div className="header-badges-right">
                      {explanation.groundedInNotes ? (
                        <span className="grounded-badge success">✓ Grounded in Note</span>
                      ) : (
                        <span className="grounded-badge warning">⚠️ Supplementary Context</span>
                      )}

                      {/* Chatbot Continuity Button */}
                      {onOpenChat && (
                        <button
                          type="button"
                          className="primary-btn btn-sm"
                          onClick={() =>
                            onOpenChat(
                              note,
                              `Can you explain more about "${explanation.topic}" from my notes?`
                            )
                          }
                          title="Continue discussion in Ask This Note chatbot"
                        >
                          💬 Continue in Ask Note
                        </button>
                      )}
                    </div>
                  </div>

                  {explanation.missingInformationNotice && (
                    <div className="missing-info-alert">
                      <span className="alert-icon">ℹ️</span>
                      <div>
                        <strong>Notice:</strong> {explanation.missingInformationNotice}
                      </div>
                    </div>
                  )}

                  <div className="explanation-section">
                    <h4 className="section-title">💡 Simple Explanation</h4>
                    <p className="explanation-prose">{explanation.simpleExplanation}</p>
                  </div>

                  {explanation.keyIdea && (
                    <div className="key-idea-callout">
                      <div className="callout-label">🔑 Core Idea in 1 Sentence:</div>
                      <div className="callout-content">{explanation.keyIdea}</div>
                    </div>
                  )}

                  {explanation.example && (
                    <div className="explanation-section">
                      <h4 className="section-title">🎯 Intuitive Analogy / Everyday Example</h4>
                      <div className="example-box">
                        <p>{explanation.example}</p>
                      </div>
                    </div>
                  )}

                  {Array.isArray(explanation.stepByStep) && explanation.stepByStep.length > 0 && (
                    <div className="explanation-section">
                      <h4 className="section-title">📋 Step-by-Step Breakdown</h4>
                      <div className="step-by-step-list">
                        {explanation.stepByStep.map((step, idx) => (
                          <div key={idx} className="step-item">
                            <span className="step-num">{idx + 1}</span>
                            <span className="step-text">{step}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(explanation.importantTerms) && explanation.importantTerms.length > 0 && (
                    <div className="explanation-section">
                      <h4 className="section-title">📚 Key Terminology</h4>
                      <div className="terms-grid">
                        {explanation.importantTerms.map((t, idx) => (
                          <div key={idx} className="term-card">
                            <span className="term-title">{t.term}</span>
                            <span className="term-desc">{t.definition}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {explanation.examTakeaway && (
                    <div className="exam-takeaway-box">
                      <div className="takeaway-badge">⭐ Exam Takeaway</div>
                      <p>{explanation.examTakeaway}</p>
                    </div>
                  )}

                  {/* Ask This Note Footer Banner */}
                  {onOpenChat && (
                    <div className="explain-chat-cta">
                      <div>
                        <strong>Have more questions about {explanation.topic}?</strong>
                        <p>Ask follow-ups, request more examples, or clarify details with your AI tutor.</p>
                      </div>
                      <button
                        type="button"
                        className="primary-btn btn-sm"
                        onClick={() =>
                          onOpenChat(
                            note,
                            `Can you explain more about "${explanation.topic}" from my notes?`
                          )
                        }
                      >
                        💬 Chat with AI Tutor
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: QUICK REVISION */}
          {/* ================================================================= */}
          {activeTab === "revision" && (
            <div className="revision-container">
              <div className="revision-control-bar">
                <div className="duration-picker-group">
                  <span className="picker-label">Revision Target:</span>
                  {[
                    { key: "5min", label: "⚡ 5-Minute", subtitle: "Lightning High-Yield" },
                    { key: "15min", label: "⏱️ 15-Minute", subtitle: "Balanced Cram" },
                    { key: "30min", label: "📚 30-Minute", subtitle: "Comprehensive Sheet" }
                  ].map((dur) => (
                    <button
                      key={dur.key}
                      type="button"
                      className={`duration-pill-btn ${revisionDuration === dur.key ? "active" : ""}`}
                      onClick={() => {
                        setRevisionDuration(dur.key);
                        if (!quickRevisions[dur.key]) {
                          fetchQuickRevision(dur.key, false);
                        }
                      }}
                    >
                      <span className="pill-title">{dur.label}</span>
                      <span className="pill-sub">{dur.subtitle}</span>
                    </button>
                  ))}
                </div>

                <div className="revision-actions">
                  <button
                    type="button"
                    className="primary-btn btn-sm"
                    onClick={handleCopyRevision}
                    disabled={!currentRevision || revisionLoading}
                  >
                    {copySuccess ? "✓ Copied!" : "📋 Copy Revision Sheet"}
                  </button>
                </div>
              </div>

              {copySuccess && (
                <div className="copy-toast">
                  ✓ Revision sheet copied to clipboard! Ready to paste into your notes or share.
                </div>
              )}

              {revisionLoading && (
                <div className="study-loading-state">
                  <div className="study-spinner"></div>
                  <h3>Formulating {revisionDuration} Revision Sheet...</h3>
                  <p>Distilling must-know points, core formulas, and test-day traps for rapid recall.</p>
                </div>
              )}

              {revisionError && !revisionLoading && (
                <div className="study-error-state">
                  <p>{revisionError}</p>
                  <button
                    className="primary-btn btn-sm"
                    type="button"
                    onClick={() => fetchQuickRevision(revisionDuration, false)}
                  >
                    Try Again
                  </button>
                </div>
              )}

              {currentRevision && !revisionLoading && (
                <div className="revision-sheet">
                  <div className="revision-headline-card">
                    <span className="revision-target-tag">
                      🎯 {currentRevision.duration.toUpperCase()} REVISION FOCUS
                    </span>
                    <h2>{currentRevision.headline}</h2>
                  </div>

                  {Array.isArray(currentRevision.mustKnowPoints) && currentRevision.mustKnowPoints.length > 0 && (
                    <div className="revision-card">
                      <h3 className="revision-card-title">🔥 Absolute Must-Know Points</h3>
                      <ul className="must-know-list">
                        {currentRevision.mustKnowPoints.map((pt, i) => (
                          <li key={i}>
                            <span className="must-bullet">★</span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {Array.isArray(currentRevision.formulasAndRules) && currentRevision.formulasAndRules.length > 0 && (
                    <div className="revision-card">
                      <h3 className="revision-card-title">📐 Key Formulas & Core Rules</h3>
                      <div className="formulas-rule-grid">
                        {currentRevision.formulasAndRules.map((rule, i) => (
                          <div key={i} className="formula-rule-pill">
                            <code>{rule}</code>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(currentRevision.quickComparisons) && currentRevision.quickComparisons.length > 0 && (
                    <div className="revision-card">
                      <h3 className="revision-card-title">⚖️ Quick Distinctions (Never Confuse)</h3>
                      <div className="comparisons-list">
                        {currentRevision.quickComparisons.map((c, i) => (
                          <div key={i} className="comparison-card">
                            <div className="comp-header">
                              <span className="comp-tag">{c.conceptA}</span>
                              <span className="comp-vs">VS</span>
                              <span className="comp-tag">{c.conceptB}</span>
                            </div>
                            <p className="comp-body">{c.distinction}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {Array.isArray(currentRevision.commonMistakes) && currentRevision.commonMistakes.length > 0 && (
                    <div className="revision-card traps-card">
                      <h3 className="revision-card-title">⚠️ Common Exam Pitfalls & Traps</h3>
                      <ul className="traps-list">
                        {currentRevision.commonMistakes.map((mistake, i) => (
                          <li key={i}>
                            <span className="trap-icon">❌</span>
                            <span>{mistake}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {Array.isArray(currentRevision.lastMinuteTips) && currentRevision.lastMinuteTips.length > 0 && (
                    <div className="revision-card tips-card">
                      <h3 className="revision-card-title">💡 Last-Minute Test-Day Tips</h3>
                      <ul className="tips-list">
                        {currentRevision.lastMinuteTips.map((tip, i) => (
                          <li key={i}>
                            <span className="tip-bullet">🚀</span>
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Navigation Jump Bar */}
                  <div className="revision-jump-bar">
                    <button
                      type="button"
                      className="secondary-btn btn-sm"
                      onClick={() => setActiveTab("guide")}
                    >
                      📖 Return to Full Study Guide
                    </button>
                    <button
                      type="button"
                      className="secondary-btn btn-sm"
                      onClick={() => setActiveTab("summary")}
                    >
                      📋 View AI Summary
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 4: PHASE 5 AI FLASHCARDS & INTERACTIVE STUDY SESSION */}
          {/* ================================================================= */}
          {activeTab === "flashcards" && (
            <div className="flashcards-wrapper">
              {/* Generation & Settings Control Bar */}
              <div className="flashcard-toolbar">
                <div className="flashcard-config-row">
                  <div className="config-item">
                    <label>Cards Count:</label>
                    <div className="count-pills">
                      {[5, 10, 15, 20].map((num) => (
                        <button
                          key={num}
                          type="button"
                          className={`chip-btn ${cardCountSelect === num ? "primary-btn" : ""}`}
                          onClick={() => setCardCountSelect(num)}
                          disabled={flashcardsLoading}
                        >
                          {num} Cards
                        </button>
                      ))}
                    </div>
                  </div>

                  {candidateTopics.length > 0 && (
                    <div className="config-item">
                      <label>Focus Topic:</label>
                      <select
                        className="select-input"
                        value={cardTopicFilter}
                        onChange={(e) => setCardTopicFilter(e.target.value)}
                        disabled={flashcardsLoading}
                      >
                        <option value="">All Topics</option>
                        {candidateTopics.map((top, idx) => (
                          <option key={idx} value={top}>
                            {top}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    className="primary-btn btn-sm"
                    disabled={flashcardsLoading}
                    onClick={() => fetchOrGenerateFlashcards(true)}
                  >
                    {flashcardsLoading ? "Generating..." : "✨ Generate Cards"}
                  </button>

                  {flashcards.length > 0 && (
                    <button
                      type="button"
                      className="secondary-btn btn-sm"
                      disabled={isSavingFlashcards}
                      onClick={handleSaveFlashcardsToNote}
                    >
                      {isSavingFlashcards ? "Saving..." : "💾 Save Set"}
                    </button>
                  )}
                </div>

                {saveFlashcardMsg && <span className="save-status-msg">{saveFlashcardMsg}</span>}
              </div>

              {flashcardsLoading && (
                <div className="study-loading-state">
                  <div className="study-spinner"></div>
                  <h3>Generating AI Flashcards...</h3>
                  <p>Extracting high-yield concepts, definitions, and active-recall questions from your note.</p>
                </div>
              )}

              {flashcardsError && !flashcardsLoading && (
                <div className="study-error-state">
                  <p>{flashcardsError}</p>
                  <button
                    className="primary-btn btn-sm"
                    type="button"
                    onClick={() => fetchOrGenerateFlashcards(false)}
                  >
                    Try Again
                  </button>
                </div>
              )}

              {!flashcardsLoading && !flashcardsError && (
                <>
                  {flashcards.length === 0 ? (
                    <div className="empty-state">
                      <div className="empty-state-icon">🗂️</div>
                      <h3>No Flashcards Available</h3>
                      <p>Generate active-recall flashcards based on your uploaded study material.</p>
                      <button
                        className="primary-btn btn-sm"
                        type="button"
                        onClick={() => fetchOrGenerateFlashcards(true)}
                      >
                        Generate Flashcards
                      </button>
                    </div>
                  ) : isSessionFinished ? (
                    /* =========================================================
                       SESSION FINISHED SUMMARY SCREEN
                       ========================================================= */
                    <div className="flashcard-summary-card">
                      <div className="summary-circle-badge">
                        <span className="summary-score-pct">{masteryPercentage}%</span>
                        <span className="summary-label">Mastery</span>
                      </div>

                      <div className="summary-details">
                        <h3>Session Complete!</h3>
                        <p>You have reviewed all cards in this session.</p>

                        <div className="summary-stats-grid">
                          <div className="stat-box know-box">
                            <span className="stat-num">{masteredCount}</span>
                            <span className="stat-desc">Mastered (Know)</span>
                          </div>
                          <div className="stat-box practice-box">
                            <span className="stat-num">{needPracticeCount}</span>
                            <span className="stat-desc">Need Practice</span>
                          </div>
                        </div>

                        <div className="summary-action-buttons">
                          {needPracticeCount > 0 ? (
                            <button
                              type="button"
                              className="primary-btn"
                              onClick={() => handleRestartDeck(true)}
                            >
                              🔁 Review {needPracticeCount} Cards Needing Practice
                            </button>
                          ) : (
                            <div className="mastery-congrats">
                              🎉 Outstanding! You mastered every card in this deck!
                            </div>
                          )}

                          <button
                            type="button"
                            className="secondary-btn"
                            onClick={() => handleRestartDeck(false)}
                          >
                            🔄 Restart Full Deck ({flashcards.length})
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* =========================================================
                       ACTIVE FLASHCARD STUDY INTERFACE
                       ========================================================= */
                    <div className="flashcard-active-session">
                      {/* Sub-header: Controls & Progress */}
                      <div className="flashcard-session-meta">
                        <div className="deck-mode-tabs">
                          <button
                            type="button"
                            className={`deck-mode-pill ${reviewFilterMode === "all" ? "active" : ""}`}
                            onClick={() => handleRestartDeck(false)}
                          >
                            All Cards ({flashcards.length})
                          </button>
                          {needPracticeCount > 0 && (
                            <button
                              type="button"
                              className={`deck-mode-pill need-practice ${
                                reviewFilterMode === "need_practice" ? "active" : ""
                              }`}
                              onClick={() => handleRestartDeck(true)}
                            >
                              Need Practice ({needPracticeCount})
                            </button>
                          )}
                        </div>

                        <div className="session-progress-info">
                          <span>
                            Card <strong>{currentCardIndex + 1}</strong> of <strong>{activeDeck.length}</strong>
                          </span>
                          <button
                            type="button"
                            className={`shuffle-btn ${isShuffled ? "active" : ""}`}
                            onClick={() => setIsShuffled(!isShuffled)}
                            title="Shuffle cards"
                          >
                            🔀 {isShuffled ? "Shuffled" : "Shuffle"}
                          </button>
                          <button
                            type="button"
                            className="text-toggle-btn"
                            onClick={() => handleRestartDeck(reviewFilterMode === "need_practice")}
                            title="Restart session from card 1"
                          >
                            🔄 Restart
                          </button>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="session-progress-bar">
                        <div
                          className="progress-fill"
                          style={{
                            width: `${((currentCardIndex + 1) / activeDeck.length) * 100}%`
                          }}
                        ></div>
                      </div>

                      {/* Interactive 3D Flip Card */}
                      {currentCard && (
                        <div
                          className={`flashcard-3d-scene ${isFlipped ? "flipped" : ""}`}
                          onClick={() => setIsFlipped(!isFlipped)}
                          title="Click or press Space to flip"
                        >
                          <div className="flashcard-card">
                            {/* FRONT FACE */}
                            <div className="flashcard-face flashcard-front">
                              <div className="card-top-badges">
                                <span className="card-side-tag">Question / Concept</span>
                                {currentCard.topic && (
                                  <span className="card-topic-tag">📌 {currentCard.topic}</span>
                                )}
                                {currentCard.difficulty && (
                                  <span className={`diff-pill ${currentCard.difficulty}`}>
                                    {currentCard.difficulty}
                                  </span>
                                )}
                              </div>

                              <div className="card-text">{currentCard.question}</div>

                              <div className="card-bottom-prompt">
                                <span>Click or press <kbd>Space</kbd> to reveal answer ➔</span>
                              </div>
                            </div>

                            {/* BACK FACE */}
                            <div className="flashcard-face flashcard-back">
                              <div className="card-top-badges">
                                <span className="card-side-tag">Answer / Explanation</span>
                                {currentCard.topic && (
                                  <span className="card-topic-tag">📌 {currentCard.topic}</span>
                                )}
                              </div>

                              <div className="card-text">{currentCard.answer}</div>

                              <div className="card-bottom-prompt">
                                <span>Click or press <kbd>Space</kbd> to flip back ➔</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Rating Buttons: Know vs Need Practice */}
                      <div className="flashcard-rating-row">
                        <button
                          type="button"
                          className={`rating-btn need-practice-btn ${
                            currentCard && cardRatings[currentCard.question] === "need_practice" ? "selected" : ""
                          }`}
                          onClick={() => handleRateCard("need_practice")}
                          title="Mark as needing practice (Press 1)"
                        >
                          <span className="rating-icon">🔴</span>
                          <span>Need Practice</span>
                          <span className="shortcut-hint">[1]</span>
                        </button>

                        <button
                          type="button"
                          className="secondary-btn btn-flip"
                          onClick={() => setIsFlipped(!isFlipped)}
                          title="Flip card (Press Space)"
                        >
                          {isFlipped ? "Show Question" : "Show Answer"} <span className="shortcut-hint">[Space]</span>
                        </button>

                        <button
                          type="button"
                          className={`rating-btn know-btn ${
                            currentCard && cardRatings[currentCard.question] === "know" ? "selected" : ""
                          }`}
                          onClick={() => handleRateCard("know")}
                          title="Mark as mastered (Press 2)"
                        >
                          <span className="rating-icon">🟢</span>
                          <span>Know</span>
                          <span className="shortcut-hint">[2]</span>
                        </button>
                      </div>

                      {/* Arrow Navigation Controls */}
                      <div className="flashcard-nav-controls">
                        <button
                          type="button"
                          className="secondary-btn btn-sm"
                          disabled={currentCardIndex === 0}
                          onClick={() => {
                            setIsFlipped(false);
                            setCurrentCardIndex((prev) => prev - 1);
                          }}
                        >
                          ◀ Previous
                        </button>

                        <span className="keyboard-helper-text">
                          Use <kbd>←</kbd> <kbd>→</kbd> arrows to navigate
                        </span>

                        <button
                          type="button"
                          className="secondary-btn btn-sm"
                          onClick={() => {
                            if (currentCardIndex < activeDeck.length - 1) {
                              setIsFlipped(false);
                              setCurrentCardIndex((prev) => prev + 1);
                            } else {
                              setIsSessionFinished(true);
                            }
                          }}
                        >
                          {currentCardIndex < activeDeck.length - 1 ? "Next ▶" : "Finish ▶"}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 5: SMART REVISION & WEAK TOPICS */}
          {/* ================================================================= */}
          {activeTab === "smart" && (
            <div className="smart-revision-container">
              <div className="smart-revision-header">
                <div>
                  <span className="smart-badge">🧠 Telemetry-Driven Study</span>
                  <h3>Smart Revision & Weak Concepts</h3>
                  <p>
                    Aggregated from your actual study interactions: missed quiz questions and flashcards
                    marked "Need Practice".
                  </p>
                </div>

                {savedQuizReview && (
                  <div className="quiz-summary-pill">
                    Latest Quiz: <strong>{savedQuizReview.percentage}%</strong> ({savedQuizReview.correct}/
                    {savedQuizReview.total})
                  </div>
                )}
              </div>

              {smartRevisionData.length === 0 ? (
                <div className="empty-state smart-empty">
                  <div className="empty-state-icon">🌟</div>
                  <h3>No Weak Topics Detected Yet!</h3>
                  <p>
                    As you take practice quizzes or mark flashcards as "Need Practice", your weak areas
                    will automatically appear here with tailored revision shortcuts.
                  </p>
                  <div className="smart-empty-actions">
                    <button
                      type="button"
                      className="primary-btn btn-sm"
                      onClick={() => setActiveTab("flashcards")}
                    >
                      🗂️ Study Flashcards
                    </button>
                    <button
                      type="button"
                      className="secondary-btn btn-sm"
                      onClick={() => setActiveTab("quiz")}
                    >
                      🎯 Take Practice Quiz
                    </button>
                  </div>
                </div>
              ) : (
                <div className="smart-revision-grid">
                  <div className="smart-metrics-row">
                    <div className="metric-card">
                      <span className="metric-val">{smartRevisionData.length}</span>
                      <span className="metric-label">Concepts to Revisit</span>
                    </div>
                    <div className="metric-card">
                      <span className="metric-val">{needPracticeCount}</span>
                      <span className="metric-label">Flashcards Needing Practice</span>
                    </div>
                    <div className="metric-card">
                      <span className="metric-val">
                        {savedQuizReview?.incorrectQuestions?.length || 0}
                      </span>
                      <span className="metric-label">Missed Quiz Questions</span>
                    </div>
                  </div>

                  <div className="weak-topics-list">
                    <h4>Targeted Topic Review</h4>
                    {smartRevisionData.map((item, idx) => (
                      <div key={idx} className="weak-topic-item">
                        <div className="weak-topic-header">
                          <span className="weak-topic-title">📌 {item.topic}</span>
                          <div className="weak-topic-tags">
                            {item.cards.length > 0 && (
                              <span className="weak-tag flashcard-tag">
                                🗂️ {item.cards.length} Flashcard{item.cards.length > 1 ? "s" : ""}
                              </span>
                            )}
                            {item.questions.length > 0 && (
                              <span className="weak-tag quiz-tag">
                                🎯 {item.questions.length} Quiz Mistake{item.questions.length > 1 ? "s" : ""}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Associated Flashcards or Questions Preview */}
                        {item.cards.length > 0 && (
                          <div className="weak-preview-cards">
                            {item.cards.map((c, cIdx) => (
                              <div key={cIdx} className="weak-card-snippet">
                                <strong>Q:</strong> {c.question}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Targeted Action Buttons */}
                        <div className="weak-topic-actions">
                          <button
                            type="button"
                            className="secondary-btn btn-sm"
                            onClick={() => {
                              setExplainTopic(item.topic);
                              setActiveTab("explain");
                            }}
                          >
                            💡 Explain Simply
                          </button>

                          <button
                            type="button"
                            className="secondary-btn btn-sm"
                            onClick={() => {
                              setCardTopicFilter(item.topic);
                              setActiveTab("flashcards");
                              handleRestartDeck(false);
                            }}
                          >
                            🗂️ Review in Flashcards
                          </button>

                          {onOpenChat && (
                            <button
                              type="button"
                              className="secondary-btn btn-sm"
                              onClick={() =>
                                onOpenChat(
                                  note,
                                  `Can you help me understand "${item.topic}" from my notes? I need practice with it.`
                                )
                              }
                            >
                              💬 Ask Tutor
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {needPracticeCount > 0 && (
                    <div className="smart-bottom-action">
                      <button
                        type="button"
                        className="primary-btn"
                        onClick={() => {
                          setActiveTab("flashcards");
                          handleRestartDeck(true);
                        }}
                      >
                        🔁 Practice All {needPracticeCount} Weak Flashcards Now
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 6: EMBEDDED PRACTICE QUIZ */}
          {/* ================================================================= */}
          {activeTab === "quiz" && (
            <div className="quiz-wrapper">
              {quizQuestions.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">🎯</div>
                  <h3>No Quiz Questions Ready</h3>
                  <p>Generate practice questions directly from this note to test your knowledge.</p>
                  {tabQuizError && (
                    <p className="status-error-inline" style={{ marginBottom: "0.8rem" }}>
                      {tabQuizError}
                    </p>
                  )}
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={isGeneratingTabQuiz}
                    onClick={handleGenerateTabQuiz}
                  >
                    {isGeneratingTabQuiz ? "✨ Generating AI Questions..." : "✨ Generate AI Practice Quiz"}
                  </button>
                </div>
              ) : (
                <div className="embedded-quiz-card">
                  <div className="quiz-header-row">
                    <div className="quiz-progress-text">
                      Question <strong>{currentQuizIndex + 1}</strong> of <strong>{quizQuestions.length}</strong>
                    </div>
                    <div className="quiz-score-badge">
                      Score:{" "}
                      <strong>
                        {quizQuestions.reduce((acc, q, idx) => {
                          if (!q) return acc;
                          const userChoice = quizAnswers[idx];
                          if (userChoice === undefined) return acc;
                          const correctIdx =
                            typeof q.correctIndex === "number"
                              ? q.correctIndex
                              : Array.isArray(q.options) && q.correctAnswer
                              ? q.options.findIndex(
                                  (opt) => String(opt).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase()
                                )
                              : -1;
                          return acc + (userChoice === correctIdx ? 1 : 0);
                        }, 0)}
                      </strong>{" "}
                      / {Object.keys(quizAnswers).length}
                    </div>
                  </div>

                  <div className="quiz-card">
                    <h3 className="quiz-question-title">
                      {currentQuizIndex + 1}. {quizQuestions[currentQuizIndex]?.question}
                    </h3>

                    <div className="quiz-options-list">
                      {(quizQuestions[currentQuizIndex]?.options || []).map((opt, optIdx) => {
                        const targetCorrect =
                          typeof quizQuestions[currentQuizIndex]?.correctIndex === "number"
                            ? quizQuestions[currentQuizIndex].correctIndex
                            : Array.isArray(quizQuestions[currentQuizIndex]?.options) && quizQuestions[currentQuizIndex]?.correctAnswer
                            ? quizQuestions[currentQuizIndex].options.findIndex(
                                (o) => String(o).trim().toLowerCase() === String(quizQuestions[currentQuizIndex].correctAnswer).trim().toLowerCase()
                              )
                            : -1;
                        const isAnswered = quizAnswers[currentQuizIndex] !== undefined;
                        const isSelected = quizAnswers[currentQuizIndex] === optIdx;
                        const isCorrect = optIdx === targetCorrect;

                        let optClass = "quiz-option-btn";
                        if (isAnswered) {
                          if (isCorrect) optClass += " option-correct";
                          else if (isSelected) optClass += " option-incorrect";
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            className={optClass}
                            disabled={isAnswered}
                            onClick={() => {
                              if (quizAnswers[currentQuizIndex] !== undefined) return;
                              setQuizAnswers((prev) => ({
                                ...prev,
                                [currentQuizIndex]: optIdx
                              }));
                            }}
                          >
                            <span className="option-letter">{String.fromCharCode(65 + optIdx)}</span>
                            <span className="option-label">{opt}</span>
                            {isAnswered && isCorrect && <span className="option-status-icon">✓</span>}
                            {isAnswered && isSelected && !isCorrect && (
                              <span className="option-status-icon">✗</span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {quizAnswers[currentQuizIndex] !== undefined && (
                      <div className="quiz-explanation-box">
                        <strong>Explanation:</strong>
                        <p>{quizQuestions[currentQuizIndex]?.explanation || "Refer to note content."}</p>
                      </div>
                    )}
                  </div>

                  <div className="quiz-nav-row">
                    <button
                      type="button"
                      className="secondary-btn"
                      disabled={currentQuizIndex === 0}
                      onClick={() => setCurrentQuizIndex((prev) => prev - 1)}
                    >
                      ◀ Previous
                    </button>
                    {currentQuizIndex < quizQuestions.length - 1 ? (
                      <button
                        type="button"
                        className="primary-btn"
                        onClick={() => setCurrentQuizIndex((prev) => prev + 1)}
                      >
                        Next Question ▶
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => {
                          setQuizAnswers({});
                          setCurrentQuizIndex(0);
                        }}
                      >
                        Restart Quiz
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 7: AI SUMMARY & KEY POINTS */}
          {/* ================================================================= */}
          {activeTab === "summary" && (
            <div className="summary-tab-content">
              {(note.quickSummary || note.summary) && (
                <div className="guide-card">
                  <h3 className="guide-card-title">📋 Quick Summary</h3>
                  <pre className="ai-pre-text">{note.quickSummary || note.summary}</pre>
                </div>
              )}

              {note.detailedSummary && (
                <div className="guide-card">
                  <h3 className="guide-card-title">📖 Detailed Summary</h3>
                  <pre className="ai-pre-text">{note.detailedSummary}</pre>
                </div>
              )}

              {Array.isArray(note.keyPoints) && note.keyPoints.length > 0 && (
                <div className="guide-card">
                  <h3 className="guide-card-title">🎯 Key Takeaways</h3>
                  <ul className="ai-points-list">
                    {note.keyPoints.map((point, idx) => (
                      <li key={idx}>{point}</li>
                    ))}
                  </ul>
                </div>
              )}

              {Array.isArray(note.importantDefinitions) && note.importantDefinitions.length > 0 && (
                <div className="guide-card">
                  <h3 className="guide-card-title">📚 Important Definitions</h3>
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
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 8: ORIGINAL NOTE CONTENT */}
          {/* ================================================================= */}
          {activeTab === "original" && (
            <div className="original-note-content">
              <div className="guide-card">
                <div className="note-card-meta-top">
                  <h3>Original Content</h3>
                  {note.fileUrl && (
                    <a
                      className="file-link"
                      href={`${import.meta.env.VITE_SERVER_URL || "http://localhost:5000"}${note.fileUrl}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      📎 Download Attached File ({note.originalName || "Document"})
                    </a>
                  )}
                </div>

                {note.textContent ? (
                  <pre className="original-text-block">{note.textContent}</pre>
                ) : (
                  <p className="no-text-msg">
                    No text extracted. Attached file: {note.originalName || "PDF Document"}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 9: RELATED NOTES & CONCEPTS */}
          {/* ================================================================= */}
          {activeTab === "related" && (
            <div className="related-tab-content">
              <div className="guide-card">
                <RelatedNotesSection
                  noteId={note._id}
                  currentNoteTitle={note.title}
                  onSelectNote={(selectedNote) => {
                    if (onNoteUpdated) {
                      onNoteUpdated(selectedNote);
                    }
                    setActiveTab("guide");
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default StudyModal;
