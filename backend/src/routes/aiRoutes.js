import express from "express";
import {
  testAI,
  summarizeNote,
  askNote,
  chatWithNote,
  getNoteChatHistory,
  clearNoteChatHistory,
  getStudyTools,
  explainNoteConcept,
  getOrGenerateStudyGuide,
  getOrGenerateQuickRevision,
  getOrGenerateFlashcards,
  saveNoteFlashcards
} from "../controllers/aiController.js";
import {
  generateQuestions,
  getNoteQuestions,
  semanticSearchNotes,
  getRelatedNotes
} from "../controllers/noteController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/test", testAI);

// Phase 6 routes
router.get("/notes/search", protect, semanticSearchNotes);
router.get("/notes/:noteId/related", protect, getRelatedNotes);

router.post("/notes/:noteId/summarize", protect, summarizeNote);
router.post("/notes/:noteId/ai-process", protect, summarizeNote);
router.post("/notes/:noteId/generate-questions", protect, generateQuestions);
router.get("/notes/:noteId/questions", protect, getNoteQuestions);
router.post("/notes/:noteId/ask", protect, askNote);
router.post("/notes/:noteId/chat", protect, chatWithNote);
router.get("/notes/:noteId/chat", protect, getNoteChatHistory);
router.delete("/notes/:noteId/chat", protect, clearNoteChatHistory);
router.get("/notes/:noteId/study", protect, getStudyTools);
router.post("/notes/:noteId/study", protect, getStudyTools);

// Phase 4 routes under /api/ai
router.post("/notes/:noteId/explain", protect, explainNoteConcept);
router.get("/notes/:noteId/study-guide", protect, getOrGenerateStudyGuide);
router.post("/notes/:noteId/study-guide", protect, getOrGenerateStudyGuide);
router.get("/notes/:noteId/quick-revision", protect, getOrGenerateQuickRevision);
router.post("/notes/:noteId/quick-revision", protect, getOrGenerateQuickRevision);

// Phase 5 routes under /api/ai
router.get("/notes/:noteId/flashcards", protect, getOrGenerateFlashcards);
router.post("/notes/:noteId/flashcards", protect, getOrGenerateFlashcards);
router.post("/notes/:noteId/flashcards/save", protect, saveNoteFlashcards);

export default router;
