import express from "express";
import {
  createNote,
  getNotes,
  toggleNoteLike,
  processNoteAI,
  generateQuestions,
  getNoteQuestions,
  semanticSearchNotes,
  getRelatedNotes
} from "../controllers/noteController.js";
import {
  chatWithNote,
  getNoteChatHistory,
  clearNoteChatHistory,
  askNote,
  explainNoteConcept,
  getOrGenerateStudyGuide,
  getOrGenerateQuickRevision,
  getOrGenerateFlashcards,
  saveNoteFlashcards
} from "../controllers/aiController.js";
import { protect } from "../middleware/authMiddleware.js";
import { upload } from "../utils/upload.js";

const router = express.Router();

// Phase 6: Semantic search route (must be mounted before /:noteId dynamic routes)
router.get("/search", protect, semanticSearchNotes);

router.get("/", protect, getNotes);
router.post("/", protect, upload.single("file"), createNote);
router.post("/:noteId/like", protect, toggleNoteLike);
router.get("/:noteId/related", protect, getRelatedNotes);
router.post("/:noteId/ai-process", protect, processNoteAI);
router.post("/:noteId/generate-questions", protect, generateQuestions);
router.get("/:noteId/questions", protect, getNoteQuestions);
router.post("/:noteId/chat", protect, chatWithNote);
router.get("/:noteId/chat", protect, getNoteChatHistory);
router.delete("/:noteId/chat", protect, clearNoteChatHistory);
router.post("/:noteId/ask", protect, askNote);

// Phase 4 routes
router.post("/:noteId/explain", protect, explainNoteConcept);
router.get("/:noteId/study-guide", protect, getOrGenerateStudyGuide);
router.post("/:noteId/study-guide", protect, getOrGenerateStudyGuide);
router.get("/:noteId/quick-revision", protect, getOrGenerateQuickRevision);
router.post("/:noteId/quick-revision", protect, getOrGenerateQuickRevision);


// Phase 5 routes
router.get("/:noteId/flashcards", protect, getOrGenerateFlashcards);
router.post("/:noteId/flashcards", protect, getOrGenerateFlashcards);
router.post("/:noteId/flashcards/save", protect, saveNoteFlashcards);

export default router;
