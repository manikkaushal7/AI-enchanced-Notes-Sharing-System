import { useState, useMemo, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import api from "../api/client";

/**
 * Normalizes questions from various possible backend/database formats:
 * - note.practiceQuestions.mcqs (MCQs with correctAnswer string)
 * - note.studyTools.quiz (quiz with correctIndex number)
 * - Raw questions array
 */
const normalizeMcqList = (questionsData, note) => {
  let list = [];
  if (Array.isArray(questionsData?.mcqs) && questionsData.mcqs.length > 0) {
    list = questionsData.mcqs;
  } else if (Array.isArray(questionsData?.quiz) && questionsData.quiz.length > 0) {
    list = questionsData.quiz;
  } else if (Array.isArray(questionsData) && questionsData.length > 0) {
    list = questionsData;
  } else if (Array.isArray(note?.practiceQuestions?.mcqs) && note.practiceQuestions.mcqs.length > 0) {
    list = note.practiceQuestions.mcqs;
  } else if (Array.isArray(note?.studyTools?.quiz) && note.studyTools.quiz.length > 0) {
    list = note.studyTools.quiz;
  }

  return list
    .filter((q) => q && typeof q === "object")
    .map((q, idx) => {
      const questionText = q.question || q.title || `Question ${idx + 1}`;
      let options = Array.isArray(q.options)
        ? q.options.map((opt) => (opt !== null && opt !== undefined ? String(opt).trim() : "")).filter(Boolean)
        : [];

      if (options.length === 0) {
        options = ["True", "False", "Not specified in note", "None of the above"];
      }

      // Determine correct answer string
      let correctAnswer = "";
      if (q.correctAnswer !== undefined && q.correctAnswer !== null) {
        correctAnswer = String(q.correctAnswer).trim();
      } else if (typeof q.correctIndex === "number" && options[q.correctIndex] !== undefined) {
        correctAnswer = options[q.correctIndex];
      } else {
        correctAnswer = options[0] || "";
      }

      return {
        id: q._id || idx,
        question: questionText,
        options,
        correctAnswer,
        explanation: q.explanation || "Refer to your note's main concepts for details.",
        topic: q.topic || note?.title || "Core Concept"
      };
    });
};

const PracticeQuizModal = ({
  note = {},
  questionsData = null,
  onClose,
  onReconfigure,
  onNoteUpdated
}) => {
  // Normalize MCQs
  const normalizedMcqs = useMemo(
    () => normalizeMcqList(questionsData, note),
    [questionsData, note]
  );

  const shortAnswer = useMemo(() => {
    return Array.isArray(questionsData?.shortAnswer)
      ? questionsData.shortAnswer
      : Array.isArray(note?.practiceQuestions?.shortAnswer)
      ? note.practiceQuestions.shortAnswer
      : [];
  }, [questionsData, note]);

  const longAnswer = useMemo(() => {
    return Array.isArray(questionsData?.longAnswer)
      ? questionsData.longAnswer
      : Array.isArray(note?.practiceQuestions?.longAnswer)
      ? note.practiceQuestions.longAnswer
      : [];
  }, [questionsData, note]);

  const totalMcqs = normalizedMcqs.length;

  const [activeTab, setActiveTab] = useState(() => {
    if (totalMcqs > 0) return "mcq";
    if (shortAnswer.length > 0) return "short";
    if (longAnswer.length > 0) return "long";
    return "mcq";
  });

  const [currentMcqIndex, setCurrentMcqIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState({}); // { [index]: selectedOptionString }
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [revealedAnswers, setRevealedAnswers] = useState({});
  const [writtenDrafts, setWrittenDrafts] = useState({});
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  // Generation state if launched with no existing questions
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState("");
  const [liveQuestions, setLiveQuestions] = useState(null);

  // Reset quiz session cleanly when switching to a different note without remounting
  useEffect(() => {
    setCurrentMcqIndex(0);
    setUserAnswers({});
    setIsSubmitted(false);
    setRevealedAnswers({});
    setWrittenDrafts({});
    setShowExitConfirm(false);
    setShowSubmitConfirm(false);
    setLiveQuestions(null);
    setGenerationError("");
    setActiveTab(() => {
      if (normalizedMcqs.length > 0) return "mcq";
      if (shortAnswer.length > 0) return "short";
      if (longAnswer.length > 0) return "long";
      return "mcq";
    });
  }, [note?._id]);

  // If liveQuestions were generated during this session, use those
  const effectiveMcqs = useMemo(() => {
    if (liveQuestions) {
      return normalizeMcqList(liveQuestions, note);
    }
    return normalizedMcqs;
  }, [liveQuestions, normalizedMcqs, note]);

  const effectiveTotal = effectiveMcqs.length;

  // Answer selection
  const handleSelectOption = (opt) => {
    if (isSubmitted) return;
    setUserAnswers((prev) => ({
      ...prev,
      [currentMcqIndex]: opt
    }));
  };

  const handleNext = () => {
    if (currentMcqIndex < effectiveTotal - 1) {
      setCurrentMcqIndex((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentMcqIndex > 0) {
      setCurrentMcqIndex((prev) => prev - 1);
    }
  };

  const handleJumpToQuestion = (idx) => {
    if (idx >= 0 && idx < effectiveTotal) {
      setCurrentMcqIndex(idx);
    }
  };

  const answeredCount = Object.keys(userAnswers).length;

  const handleSubmitQuiz = () => {
    if (answeredCount < effectiveTotal) {
      setShowSubmitConfirm(true);
      return;
    }
    setIsSubmitted(true);
  };

  const handleRetakeQuiz = () => {
    setUserAnswers({});
    setIsSubmitted(false);
    setCurrentMcqIndex(0);
  };

  // Safe score and review computation
  const results = useMemo(() => {
    if (!isSubmitted || effectiveTotal === 0) return null;

    let correctCount = 0;
    const reviewList = [];
    const missedTopicsSet = new Set();

    effectiveMcqs.forEach((q, idx) => {
      const studentAns = userAnswers[idx];
      const normalizedStudent = String(studentAns || "").trim().toLowerCase();
      const normalizedTarget = String(q.correctAnswer || "").trim().toLowerCase();
      const isCorrect = Boolean(studentAns && normalizedStudent === normalizedTarget);

      if (isCorrect) {
        correctCount++;
      } else {
        if (q.topic) {
          missedTopicsSet.add(q.topic);
        }
      }

      reviewList.push({
        questionIndex: idx + 1,
        question: q.question,
        options: q.options || [],
        userAnswer: studentAns || "No answer selected",
        correctAnswer: q.correctAnswer,
        isCorrect,
        explanation: q.explanation,
        topic: q.topic || "Core Concept"
      });
    });

    const incorrectCount = effectiveTotal - correctCount;
    const percentage = Math.round((correctCount / effectiveTotal) * 100);

    return {
      total: effectiveTotal,
      correct: correctCount,
      incorrect: incorrectCount,
      percentage,
      reviewList,
      topicsToRevise: Array.from(missedTopicsSet)
    };
  }, [isSubmitted, effectiveTotal, effectiveMcqs, userAnswers]);

  // Persist quiz results to localStorage for Smart Revision tracking
  useEffect(() => {
    if (results && isSubmitted && note?._id) {
      try {
        localStorage.setItem(
          `quiz_review_${note._id}`,
          JSON.stringify({
            updatedAt: new Date().toISOString(),
            total: results.total,
            correct: results.correct,
            incorrect: results.incorrect,
            percentage: results.percentage,
            topicsToRevise: results.topicsToRevise || [],
            incorrectQuestions: results.reviewList
              .filter((r) => !r.isCorrect)
              .map((r) => ({
                questionIndex: r.questionIndex,
                question: r.question,
                userAnswer: r.userAnswer,
                correctAnswer: r.correctAnswer,
                explanation: r.explanation,
                topic: r.topic
              }))
          })
        );
      } catch (_e) {}
    }
  }, [results, isSubmitted, note?._id]);

  // Safe close handler
  const handleRequestClose = useCallback(() => {
    if (!isSubmitted && answeredCount > 0) {
      setShowExitConfirm(true);
    } else {
      onClose();
    }
  }, [isSubmitted, answeredCount, onClose]);

  // Lock background dashboard scroll & support Escape key while quiz is open
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        if (showExitConfirm) {
          setShowExitConfirm(false);
        } else if (showSubmitConfirm) {
          setShowSubmitConfirm(false);
        } else {
          handleRequestClose();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showExitConfirm, showSubmitConfirm, handleRequestClose]);

  // On-demand question generation if opened without existing questions
  const handleGenerateOnDemand = async () => {
    if (isGenerating || !note?._id) return;
    setIsGenerating(true);
    setGenerationError("");

    try {
      let response;
      try {
        response = await api.post(`/notes/${note._id}/generate-questions`, {
          difficulty: "medium",
          numberOfQuestions: 10,
          types: ["mcq"]
        });
      } catch (_firstErr) {
        response = await api.post(`/ai/notes/${note._id}/generate-questions`, {
          difficulty: "medium",
          numberOfQuestions: 10,
          types: ["mcq"]
        });
      }

      const generated =
        response?.data?.practiceQuestions ||
        (response?.data?.mcqs ? response.data : null);

      if (generated) {
        setLiveQuestions(generated);
        if (onNoteUpdated) {
          onNoteUpdated(response.data);
        }
      } else {
        throw new Error("Could not extract generated questions from response.");
      }
    } catch (err) {
      console.error("Failed to generate quiz questions:", err);
      setGenerationError(
        err.response?.data?.message ||
        "Could not generate questions. Ensure this note has readable text or an AI summary."
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const currentMcq = effectiveMcqs[currentMcqIndex] || null;
  const progressPercent = effectiveTotal > 0 ? Math.round(((currentMcqIndex + 1) / effectiveTotal) * 100) : 0;
  const difficultyDisplay = (questionsData?.difficulty || note?.practiceQuestions?.difficulty || "Medium").toUpperCase();

  const modalContent = (
    <div
      className="modal-overlay quiz-modal-overlay"
      role="presentation"
      onClick={handleRequestClose}
      onMouseEnter={(e) => e.stopPropagation()}
      onMouseLeave={(e) => e.stopPropagation()}
    >
      <section
        className="quiz-fullscreen-container"
        role="dialog"
        aria-modal="true"
        aria-label={`Interactive Quiz: ${note.title || "Study Quiz"}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* =========================================================================
            HEADER: TITLE, PROGRESS, BADGES, AND EXIT
           ========================================================================= */}
        <header className="quiz-fs-header">
          <div className="quiz-fs-header-left">
            <div className="quiz-fs-meta-row">
              <span className="ai-badge-pill">🎯 Interactive Quiz</span>
              <span className="quiz-diff-badge">{difficultyDisplay}</span>
              {effectiveTotal > 0 && !isSubmitted && (
                <span className="quiz-counter-pill">
                  Question <strong>{currentMcqIndex + 1}</strong> of <strong>{effectiveTotal}</strong>
                </span>
              )}
            </div>
            <h2 className="quiz-fs-title" title={note.title || "Practice Quiz"}>
              {note.title || "Note Quiz"}
            </h2>
          </div>

          <div className="quiz-fs-header-right">
            {effectiveTotal > 0 && !isSubmitted && (
              <div className="quiz-answered-summary">
                <span className="answered-dot" />
                <span>{answeredCount} of {effectiveTotal} answered</span>
              </div>
            )}
            <button
              type="button"
              className="quiz-exit-btn"
              onClick={handleRequestClose}
              title="Exit Quiz"
            >
              ✕ Exit Quiz
            </button>
          </div>
        </header>

        {/* =========================================================================
            VISUAL PROGRESS BAR (IN-PROGRESS MODE)
           ========================================================================= */}
        {effectiveTotal > 0 && !isSubmitted && (
          <div className="quiz-progress-track" role="progressbar" aria-valuenow={progressPercent} aria-valuemin="0" aria-valuemax="100">
            <div
              className="quiz-progress-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}

        {/* Question Type Tabs if Short or Long answers also exist */}
        {(shortAnswer.length > 0 || longAnswer.length > 0) && (
          <nav className="quiz-type-tabs" aria-label="Question Formats">
            {effectiveTotal > 0 && (
              <button
                type="button"
                className={`tab-btn ${activeTab === "mcq" ? "active" : ""}`}
                onClick={() => setActiveTab("mcq")}
              >
                MCQs ({effectiveTotal})
              </button>
            )}
            {shortAnswer.length > 0 && (
              <button
                type="button"
                className={`tab-btn ${activeTab === "short" ? "active" : ""}`}
                onClick={() => setActiveTab("short")}
              >
                Short Answer ({shortAnswer.length})
              </button>
            )}
            {longAnswer.length > 0 && (
              <button
                type="button"
                className={`tab-btn ${activeTab === "long" ? "active" : ""}`}
                onClick={() => setActiveTab("long")}
              >
                Long Answer ({longAnswer.length})
              </button>
            )}
          </nav>
        )}

        {/* =========================================================================
            BODY CONTENT
           ========================================================================= */}
        <div className="quiz-fs-body">
          {/* TAB 1: MCQs */}
          {activeTab === "mcq" && (
            <>
              {effectiveTotal === 0 ? (
                /* EMPTY STATE / GENERATE QUESTIONS ON DEMAND */
                <div className="quiz-empty-state">
                  <div className="quiz-empty-icon">🎯</div>
                  <h3>No Practice Questions Ready Yet</h3>
                  <p>
                    Generate tailored quiz questions directly from this note to test your understanding.
                  </p>
                  {generationError && (
                    <div className="status-error-inline" style={{ marginBottom: "1rem" }}>
                      {generationError}
                    </div>
                  )}
                  <button
                    type="button"
                    className="primary-btn btn-lg"
                    disabled={isGenerating}
                    onClick={handleGenerateOnDemand}
                  >
                    {isGenerating ? "✨ Generating AI Quiz Questions..." : "✨ Generate AI Practice Quiz"}
                  </button>
                </div>
              ) : !isSubmitted ? (
                /* ACTIVE QUIZ SCREEN */
                <div className="quiz-active-viewport">
                  {/* Question Container */}
                  <div className="quiz-card-main">
                    <div className="quiz-q-meta-strip">
                      <span className="quiz-topic-tag">
                        📌 {currentMcq?.topic || "Core Subject"}
                      </span>
                      <span className="quiz-single-multi-hint">Single Choice</span>
                    </div>

                    <h3 className="quiz-q-title-large">
                      <span className="quiz-q-num-prefix">{currentMcqIndex + 1}.</span> {currentMcq?.question}
                    </h3>

                    {/* Options List */}
                    <div className="quiz-options-grid" role="radiogroup" aria-label="Question options">
                      {(currentMcq?.options || []).map((opt, optIdx) => {
                        const isSelected = userAnswers[currentMcqIndex] === opt;
                        const optionLetters = ["A", "B", "C", "D", "E", "F"];
                        const letter = optionLetters[optIdx] || String(optIdx + 1);

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            className={`quiz-option-card ${isSelected ? "selected" : ""}`}
                            onClick={() => handleSelectOption(opt)}
                          >
                            <span className="option-badge">{letter}</span>
                            <span className="option-content-text">{opt}</span>
                            {isSelected && <span className="option-checked-mark">●</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Question Quick-Jump Strip */}
                  <div className="quiz-quick-nav-strip" aria-label="Question overview">
                    <span className="quick-nav-label">Questions:</span>
                    <div className="quick-nav-chips">
                      {effectiveMcqs.map((_, idx) => {
                        const isCurrent = idx === currentMcqIndex;
                        const hasAnswer = userAnswers[idx] !== undefined;
                        let chipClass = "q-jump-chip";
                        if (isCurrent) chipClass += " current";
                        if (hasAnswer) chipClass += " answered";

                        return (
                          <button
                            key={idx}
                            type="button"
                            className={chipClass}
                            onClick={() => handleJumpToQuestion(idx)}
                            title={`Jump to Question ${idx + 1} (${hasAnswer ? "Answered" : "Unanswered"})`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Navigation Controls */}
                  <footer className="quiz-fs-footer">
                    <button
                      type="button"
                      className="secondary-btn quiz-nav-btn"
                      disabled={currentMcqIndex === 0}
                      onClick={handlePrev}
                    >
                      ◀ Previous
                    </button>

                    <div className="quiz-fs-footer-right">
                      {currentMcqIndex < effectiveTotal - 1 ? (
                        <button
                          type="button"
                          className="primary-btn quiz-nav-btn"
                          onClick={handleNext}
                        >
                          Next Question ▶
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="primary-btn submit-quiz-action-btn"
                          onClick={handleSubmitQuiz}
                        >
                          Submit Quiz ✓
                        </button>
                      )}
                    </div>
                  </footer>
                </div>
              ) : (
                /* QUIZ RESULTS & DETAILED REVIEW SCREEN */
                <div className="quiz-results-container">
                  {/* Results Header Card */}
                  <div className="quiz-results-hero">
                    <div className="score-radial-card">
                      <div className="radial-score-value">
                        {results?.percentage}%
                      </div>
                      <span className="radial-score-label">Overall Score</span>
                    </div>

                    <div className="results-hero-info">
                      <h3 className="results-headline">
                        {results?.percentage >= 80
                          ? "🎉 Excellent Mastery!"
                          : results?.percentage >= 60
                          ? "👍 Good Job! Keep Practicing."
                          : "📚 Needs Review — Check Mistakes Below"}
                      </h3>
                      <p className="results-subtext">
                        You scored <strong>{results?.correct}</strong> out of <strong>{results?.total}</strong> questions correctly.
                      </p>

                      <div className="results-stats-row">
                        <div className="results-stat-card stat-correct">
                          <span className="stat-num">✓ {results?.correct}</span>
                          <span className="stat-desc">Correct Answers</span>
                        </div>
                        <div className="results-stat-card stat-incorrect">
                          <span className="stat-num">✗ {results?.incorrect}</span>
                          <span className="stat-desc">Incorrect Answers</span>
                        </div>
                        <div className="results-stat-card stat-total">
                          <span className="stat-num">{results?.total}</span>
                          <span className="stat-desc">Total Questions</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Weak Topics to Revise */}
                  {results?.topicsToRevise?.length > 0 && (
                    <div className="quiz-revise-topics-banner">
                      <div className="revise-banner-header">
                        <span className="revise-bulb">💡</span>
                        <div>
                          <h4>Topics Recommended for Revision</h4>
                          <p>Based on your missed answers, focus your study on these concepts in your notes:</p>
                        </div>
                      </div>
                      <div className="revise-chips-container">
                        {results.topicsToRevise.map((topic, idx) => (
                          <span key={idx} className="revise-concept-chip">
                            📌 {topic}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Question-by-Question Review */}
                  <div className="quiz-review-wrapper">
                    <div className="review-section-header">
                      <h4>Detailed Answer & Explanation Review</h4>
                      <span className="review-count-badge">{effectiveTotal} Questions</span>
                    </div>

                    <div className="review-cards-stack">
                      {(results?.reviewList || []).map((item, idx) => (
                        <div
                          key={idx}
                          className={`review-item-card ${item.isCorrect ? "is-correct" : "is-incorrect"}`}
                        >
                          <div className="review-item-top">
                            <span className="review-item-num">Question {item.questionIndex}</span>
                            <span className="review-item-topic">Topic: {item.topic}</span>
                            <span className={`review-status-pill ${item.isCorrect ? "pill-correct" : "pill-incorrect"}`}>
                              {item.isCorrect ? "✓ Correct" : "✗ Incorrect"}
                            </span>
                          </div>

                          <h4 className="review-item-q-text">{item.question}</h4>

                          <div className="review-answers-box">
                            <div className="review-ans-row">
                              <span className="ans-tag">Your Choice:</span>
                              <span className={`ans-value ${item.isCorrect ? "text-correct" : "text-incorrect"}`}>
                                {item.userAnswer}
                              </span>
                            </div>

                            {!item.isCorrect && (
                              <div className="review-ans-row">
                                <span className="ans-tag">Correct Choice:</span>
                                <span className="ans-value text-correct">
                                  {item.correctAnswer}
                                </span>
                              </div>
                            )}
                          </div>

                          {item.explanation && (
                            <div className="review-explanation-box">
                              <strong>💡 Explanation & Note Context:</strong>
                              <p>{item.explanation}</p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bottom Action Bar */}
                  <footer className="quiz-results-action-bar">
                    <button type="button" className="primary-btn" onClick={handleRetakeQuiz}>
                      🔄 Retake Quiz
                    </button>
                    {onReconfigure && (
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => {
                          onClose();
                          onReconfigure();
                        }}
                      >
                        ⚙️ Configure New Quiz
                      </button>
                    )}
                    <button type="button" className="secondary-btn" onClick={onClose}>
                      ← Back to Notes
                    </button>
                  </footer>
                </div>
              )}
            </>
          )}

          {/* TAB 2: SHORT ANSWER PRACTICE */}
          {activeTab === "short" && (
            <div className="written-practice-view">
              <div className="written-practice-header">
                <h3>Short Answer Practice ({shortAnswer.length})</h3>
                <p>Test your conceptual understanding. Formulate your answer, then reveal the expected answer.</p>
              </div>

              <div className="written-cards-list">
                {shortAnswer.map((item, idx) => {
                  const isRevealed = Boolean(revealedAnswers[`short-${idx}`]);

                  return (
                    <div key={idx} className="written-card">
                      <div className="written-card-top">
                        <span className="written-card-tag">Q{idx + 1} • {item.topic || "Concept"}</span>
                        <button
                          type="button"
                          className="secondary-btn btn-sm"
                          onClick={() =>
                            setRevealedAnswers((prev) => ({
                              ...prev,
                              [`short-${idx}`]: !prev[`short-${idx}`]
                            }))
                          }
                        >
                          {isRevealed ? "Hide Answer" : "Reveal Answer"}
                        </button>
                      </div>

                      <h4 className="written-q-title">{item.question}</h4>

                      <textarea
                        className="written-practice-input"
                        placeholder="Type your practice response here (optional)..."
                        value={writtenDrafts[`short-${idx}`] || ""}
                        onChange={(e) =>
                          setWrittenDrafts((prev) => ({
                            ...prev,
                            [`short-${idx}`]: e.target.value
                          }))
                        }
                      />

                      {isRevealed && (
                        <div className="written-answer-box">
                          <div className="answer-section">
                            <strong>Expected Answer:</strong>
                            <p>{item.expectedAnswer}</p>
                          </div>
                          {item.explanation && (
                            <div className="explanation-section">
                              <strong>Note Context & Explanation:</strong>
                              <p>{item.explanation}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: LONG ANSWER PRACTICE */}
          {activeTab === "long" && (
            <div className="written-practice-view">
              <div className="written-practice-header">
                <h3>Long Answer Practice ({longAnswer.length})</h3>
                <p>In-depth analytical and descriptive questions for exam mastery.</p>
              </div>

              <div className="written-cards-list">
                {longAnswer.map((item, idx) => {
                  const isRevealed = Boolean(revealedAnswers[`long-${idx}`]);

                  return (
                    <div key={idx} className="written-card">
                      <div className="written-card-top">
                        <span className="written-card-tag">Q{idx + 1} • {item.topic || "In-Depth"}</span>
                        <button
                          type="button"
                          className="secondary-btn btn-sm"
                          onClick={() =>
                            setRevealedAnswers((prev) => ({
                              ...prev,
                              [`long-${idx}`]: !prev[`long-${idx}`]
                            }))
                          }
                        >
                          {isRevealed ? "Hide Answer" : "Reveal Reference Answer"}
                        </button>
                      </div>

                      <h4 className="written-q-title">{item.question}</h4>

                      <textarea
                        className="written-practice-input"
                        placeholder="Draft your detailed answer here (optional)..."
                        value={writtenDrafts[`long-${idx}`] || ""}
                        onChange={(e) =>
                          setWrittenDrafts((prev) => ({
                            ...prev,
                            [`long-${idx}`]: e.target.value
                          }))
                        }
                      />

                      {isRevealed && (
                        <div className="written-answer-box">
                          <div className="answer-section">
                            <strong>Detailed Reference Answer:</strong>
                            <pre className="long-ans-pre">{item.expectedAnswer}</pre>
                          </div>
                          {item.explanation && (
                            <div className="explanation-section">
                              <strong>Note Reference:</strong>
                              <p>{item.explanation}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Submit Confirmation Dialog (when questions remain unanswered) */}
        {showSubmitConfirm && (
          <div className="modal-overlay exit-confirm-overlay" role="presentation" onClick={() => setShowSubmitConfirm(false)}>
            <div className="exit-confirm-dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
              <div className="exit-confirm-icon">📝</div>
              <h3>Submit Incomplete Quiz?</h3>
              <p>
                You have answered <strong>{answeredCount}</strong> of <strong>{effectiveTotal}</strong> questions. Unanswered questions will be marked incorrect.
              </p>
              <div className="exit-confirm-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowSubmitConfirm(false)}
                >
                  Review Questions
                </button>
                <button
                  type="button"
                  className="primary-btn submit-quiz-action-btn"
                  onClick={() => {
                    setShowSubmitConfirm(false);
                    setIsSubmitted(true);
                  }}
                >
                  Submit Quiz
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Exit Confirmation Dialog */}
        {showExitConfirm && (
          <div className="modal-overlay exit-confirm-overlay" role="presentation" onClick={() => setShowExitConfirm(false)}>
            <div className="exit-confirm-dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
              <div className="exit-confirm-icon">⚠️</div>
              <h3>Exit Quiz in Progress?</h3>
              <p>
                You have answered <strong>{answeredCount}</strong> of <strong>{effectiveTotal}</strong> questions. Exiting now will discard your current quiz progress.
              </p>
              <div className="exit-confirm-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setShowExitConfirm(false)}
                >
                  Keep Practicing
                </button>
                <button
                  type="button"
                  className="danger-btn"
                  onClick={() => {
                    setShowExitConfirm(false);
                    onClose();
                  }}
                >
                  Exit Quiz
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
};

export default PracticeQuizModal;
