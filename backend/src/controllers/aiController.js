import fs from "fs";
import path from "path";
import Note from "../models/Note.js";
import NoteConversation from "../models/NoteConversation.js";
import { extractPdfText } from "../services/pdfService.js";
import {
  generateResponse,
  generateSummaryAndKeywords,
  generateStructuredNoteAI,
  askNoteQuestion,
  generateStudyTools,
  explainConceptSimply,
  generateStudyGuide,
  generateQuickRevision,
  generateFlashcards
} from "../services/geminiService.js";

const resolvePdfPath = (fileName) => {
  if (!fileName) return null;
  const p1 = path.resolve("backend/uploads/files", fileName);
  if (fs.existsSync(p1)) return p1;
  const p2 = path.resolve("uploads/files", fileName);
  if (fs.existsSync(p2)) return p2;
  return p2;
};

export const testAI = async (req, res) => {
  try {
    const response = await generateResponse(
      "Say Hello! I am working correctly."
    );

    res.json({
      success: true,
      response,
    });
  } catch (error) {
    console.error("testAI error:", error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * On-demand note summarization & key points generation
 */
export const summarizeNote = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const note = await Note.findById(noteId).populate(
      "uploader",
      "fullName username email photoUrl"
    );

    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    let content = (note.textContent || "").trim();

    // Re-extract from PDF if textContent is missing
    if (!content && note.fileName) {
      const pdfPath = resolvePdfPath(note.fileName);
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          content = await extractPdfText(pdfPath);
          if (content) {
            note.textContent = content;
          }
        } catch (err) {
          console.warn("PDF extraction warning in summarizeNote:", err.message);
        }
      }
    }

    if (!content && note.description) {
      content = note.description.trim();
    }

    if (!content || content.length < 20) {
      return res.status(400).json({
        message:
          "This note does not have readable text content. Scanned or image-only PDFs without an embedded text layer cannot be processed."
      });
    }

    const aiResult = await generateStructuredNoteAI(content, note.title);

    note.quickSummary = aiResult.quickSummary || "";
    note.detailedSummary = aiResult.detailedSummary || "";
    note.summary = aiResult.quickSummary || aiResult.detailedSummary || "";
    note.keyPoints = aiResult.keyPoints || [];
    note.importantDefinitions = aiResult.importantDefinitions || [];
    note.importantTopics = aiResult.importantTopics || [];
    note.keywords = aiResult.importantTopics || [];
    note.formulas = aiResult.formulas || [];
    note.aiProcessed = true;
    note.aiProcessedAt = new Date();

    await note.save();

    return res.json(note);
  } catch (error) {
    console.error("summarizeNote error:", error);
    return res.status(500).json({
      message: error.message || "Failed to generate AI summary."
    });
  }
};

/**
 * "Ask This Note" conversational Q&A
 */
export const askNote = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const { question, message, chatHistory = [] } = req.body;
    const queryText = (question || message || "").trim();

    if (!queryText) {
      return res.status(400).json({ message: "A question is required." });
    }

    const note = await Note.findById(noteId);
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    let content = (note.textContent || "").trim();

    // Re-extract from PDF if missing
    if (!content && note.fileName) {
      const pdfPath = resolvePdfPath(note.fileName);
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          content = await extractPdfText(pdfPath);
          if (content) {
            note.textContent = content;
          }
        } catch (err) {
          console.warn("PDF extraction warning in askNote:", err.message);
        }
      }
    }

    if (!content && note.description) {
      content = note.description.trim();
    }

    if (!content) {
      return res.status(400).json({
        message: "This note does not have readable text content. Scanned or image-only PDFs without an embedded text layer cannot be queried."
      });
    }

    const answer = await askNoteQuestion(content, queryText, chatHistory, note.title);

    return res.json({
      success: true,
      answer
    });
  } catch (error) {
    console.error("askNote error:", error);
    return res.status(500).json({ message: error.message || "Failed to process question." });
  }
};

/**
 * Phase 3: Conversational Chatbot API with Persistence and Retrieval
 * POST /notes/:id/chat and POST /ai/notes/:id/chat
 */
export const chatWithNote = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const { message, question, conversationId } = req.body;
    const userQuery = (message || question || "").trim();

    if (!userQuery) {
      return res.status(400).json({ message: "A question or message is required." });
    }

    if (userQuery.length > 2000) {
      return res.status(400).json({ message: "Question is too long (maximum 2000 characters)." });
    }

    const note = await Note.findById(noteId);
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    let content = (note.textContent || "").trim();

    // Re-extract from PDF if textContent is missing
    if (!content && note.fileName) {
      const pdfPath = resolvePdfPath(note.fileName);
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          content = await extractPdfText(pdfPath);
          if (content) {
            note.textContent = content;
            await note.save().catch(() => {});
          }
        } catch (extractErr) {
          console.warn("PDF extraction warning during note chat:", extractErr.message);
        }
      }
    }

    if (!content && note.description) {
      content = note.description.trim();
    }

    // Fall back to existing summary/key points if raw text is unavailable
    if (!content || content.length < 20) {
      const summaryContext = [
        note.detailedSummary,
        note.quickSummary,
        note.summary,
        note.keyPoints?.length ? `Key Points:\n- ${note.keyPoints.join("\n- ")}` : "",
        note.importantDefinitions?.length
          ? `Definitions:\n- ${note.importantDefinitions.map((d) => `${d.term}: ${d.definition}`).join("\n- ")}`
          : ""
      ]
        .filter(Boolean)
        .join("\n\n");

      if (summaryContext.length > 20) {
        content = summaryContext;
      }
    }

    if (!content || content.length < 10) {
      return res.status(400).json({
        message:
          "This note does not have readable text content. Scanned or image-only PDFs without an embedded text layer cannot be queried."
      });
    }

    // Load or create NoteConversation for this user and note
    const userId = req.user?._id;
    let conversation = null;

    if (conversationId) {
      // Validate conversation belongs to this authenticated user and note
      conversation = await NoteConversation.findOne({
        _id: conversationId,
        noteId: note._id,
        userId
      });
    }

    if (!conversation) {
      // Find latest conversation for this user and note, or create new
      conversation = await NoteConversation.findOne({
        noteId: note._id,
        userId
      }).sort({ updatedAt: -1 });

      if (!conversation) {
        conversation = new NoteConversation({
          noteId: note._id,
          userId,
          title: note.title,
          messages: []
        });
      }
    }

    // Use recent messages for conversation history (last 8 turns for context window efficiency)
    const recentHistory = (conversation.messages || [])
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content
      }));

    // Call Gemini with grounded prompt and retrieved chunks
    const answer = await askNoteQuestion(content, userQuery, recentHistory, note.title);

    // Save message exchange to conversation history
    const now = new Date();
    conversation.messages.push({
      role: "user",
      content: userQuery,
      timestamp: now
    });
    conversation.messages.push({
      role: "assistant",
      content: answer,
      timestamp: new Date(now.getTime() + 10)
    });

    await conversation.save();

    return res.json({
      success: true,
      answer,
      conversationId: conversation._id,
      messages: conversation.messages
    });
  } catch (error) {
    console.error("chatWithNote error:", error);
    return res.status(500).json({
      message: error.message || "Failed to process question with AI tutor."
    });
  }
};

/**
 * Retrieve chat history for a note and current user
 */
export const getNoteChatHistory = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const userId = req.user?._id;

    const conversation = await NoteConversation.findOne({
      noteId,
      userId
    }).sort({ updatedAt: -1 });

    if (!conversation) {
      return res.json({
        success: true,
        conversationId: null,
        messages: []
      });
    }

    return res.json({
      success: true,
      conversationId: conversation._id,
      messages: conversation.messages
    });
  } catch (error) {
    console.error("getNoteChatHistory error:", error);
    return res.status(500).json({ message: error.message || "Failed to load chat history." });
  }
};

/**
 * Clear chat history for a note and current user
 */
export const clearNoteChatHistory = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const userId = req.user?._id;
    const { conversationId } = req.body || {};

    if (conversationId) {
      await NoteConversation.deleteOne({ _id: conversationId, userId, noteId });
    } else {
      await NoteConversation.deleteMany({ noteId, userId });
    }

    return res.json({
      success: true,
      message: "Chat history cleared successfully."
    });
  } catch (error) {
    console.error("clearNoteChatHistory error:", error);
    return res.status(500).json({ message: error.message || "Failed to clear chat history." });
  }
};

/**
 * Generate or retrieve cached study tools (Flashcards, Quizzes, Key Takeaways)
 */
export const getStudyTools = async (req, res) => {
  try {
    const { noteId } = req.params;
    const forceRefresh = req.query.refresh === "true" || req.body.forceRefresh === true;

    const note = await Note.findById(noteId);
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    // Return cached study tools if already generated and refresh was not requested
    if (
      !forceRefresh &&
      note.studyTools &&
      Array.isArray(note.studyTools.flashcards) &&
      note.studyTools.flashcards.length > 0
    ) {
      return res.json({
        success: true,
        studyTools: note.studyTools,
        cached: true
      });
    }

    const content = (note.textContent || note.description || note.title || "").trim();
    if (content.length < 30) {
      return res.status(400).json({
        message: "This note does not have enough text content to generate study tools."
      });
    }

    const studyTools = await generateStudyTools(content, note.title);

    note.studyTools = studyTools;
    await note.save();

    return res.json({
      success: true,
      studyTools,
      cached: false
    });
  } catch (error) {
    console.error("getStudyTools error:", error);
    return res.status(500).json({ message: error.message || "Failed to generate study tools." });
  }
};

/**
 * Phase 4 Feature 1 Controller: Explain Concept Simply
 * POST /api/notes/:noteId/explain or POST /api/ai/notes/:noteId/explain
 */
export const explainNoteConcept = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const { topic = "", level = "Beginner", textSnippet = "" } = req.body;

    const note = await Note.findById(noteId);
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    let content = (note.textContent || "").trim();
    if (!content && note.fileName) {
      const pdfPath = resolvePdfPath(note.fileName);
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          content = await extractPdfText(pdfPath);
          if (content) {
            note.textContent = content;
            await note.save();
          }
        } catch (err) {
          console.warn("PDF extraction warning in explainNoteConcept:", err.message);
        }
      }
    }

    if (!content && note.description) {
      content = note.description.trim();
    }

    if (!content && !textSnippet) {
      return res.status(400).json({
        message: "This note does not have readable text content to generate an explanation."
      });
    }

    const explanation = await explainConceptSimply(
      content,
      { topic, level, textSnippet },
      note.title
    );

    return res.json({
      success: true,
      explanation
    });
  } catch (error) {
    console.error("explainNoteConcept error:", error);
    return res.status(500).json({
      message: error.message || "Failed to generate simple explanation."
    });
  }
};

/**
 * Phase 4 Feature 2 Controller: Get or Generate AI Study Guide
 * GET or POST /api/notes/:noteId/study-guide or /api/ai/notes/:noteId/study-guide
 */
export const getOrGenerateStudyGuide = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const forceRefresh =
      req.query.refresh === "true" ||
      req.body.refresh === true ||
      req.body.forceRefresh === true;

    const note = await Note.findById(noteId);
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    // Return cached study guide if present and not force-refreshing
    if (
      !forceRefresh &&
      note.studyGuide &&
      (note.studyGuide.overview || (Array.isArray(note.studyGuide.mainTopics) && note.studyGuide.mainTopics.length > 0))
    ) {
      return res.json({
        success: true,
        studyGuide: note.studyGuide,
        cached: true
      });
    }

    let content = (note.textContent || "").trim();
    if (!content && note.fileName) {
      const pdfPath = resolvePdfPath(note.fileName);
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          content = await extractPdfText(pdfPath);
          if (content) {
            note.textContent = content;
            await note.save();
          }
        } catch (err) {
          console.warn("PDF extraction warning in getOrGenerateStudyGuide:", err.message);
        }
      }
    }

    if (!content && note.description) {
      content = note.description.trim();
    }

    if (!content || content.length < 20) {
      return res.status(400).json({
        message: "This note does not have sufficient readable text to generate a comprehensive study guide."
      });
    }

    const studyGuide = await generateStudyGuide(content, note.title);

    note.studyGuide = studyGuide;
    await note.save();

    return res.json({
      success: true,
      studyGuide,
      cached: false
    });
  } catch (error) {
    console.error("getOrGenerateStudyGuide error:", error);
    return res.status(500).json({
      message: error.message || "Failed to generate study guide."
    });
  }
};

/**
 * Phase 4 Feature 3 Controller: Get or Generate Quick Revision
 * GET or POST /api/notes/:noteId/quick-revision or /api/ai/notes/:noteId/quick-revision
 */
export const getOrGenerateQuickRevision = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const duration = req.query.duration || req.body.duration || "15min";
    const forceRefresh =
      req.query.refresh === "true" ||
      req.body.refresh === true ||
      req.body.forceRefresh === true;

    const allowedDurations = ["5min", "15min", "30min"];
    const targetDuration = allowedDurations.includes(duration) ? duration : "15min";

    const note = await Note.findById(noteId);
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    // Check cached revision for this duration
    if (!forceRefresh && note.quickRevisions) {
      let cachedSheet = null;
      if (typeof note.quickRevisions.get === "function") {
        cachedSheet = note.quickRevisions.get(targetDuration);
      } else if (note.quickRevisions[targetDuration]) {
        cachedSheet = note.quickRevisions[targetDuration];
      }

      if (cachedSheet && (cachedSheet.headline || (Array.isArray(cachedSheet.mustKnowPoints) && cachedSheet.mustKnowPoints.length > 0))) {
        return res.json({
          success: true,
          quickRevision: cachedSheet,
          cached: true
        });
      }
    }

    let content = (note.textContent || "").trim();
    if (!content && note.fileName) {
      const pdfPath = resolvePdfPath(note.fileName);
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          content = await extractPdfText(pdfPath);
          if (content) {
            note.textContent = content;
            await note.save();
          }
        } catch (err) {
          console.warn("PDF extraction warning in getOrGenerateQuickRevision:", err.message);
        }
      }
    }

    if (!content && note.description) {
      content = note.description.trim();
    }

    if (!content || content.length < 20) {
      return res.status(400).json({
        message: "This note does not have sufficient readable text to generate a quick revision sheet."
      });
    }

    const quickRevision = await generateQuickRevision(
      content,
      { duration: targetDuration },
      note.title
    );

    if (!note.quickRevisions) {
      note.quickRevisions = new Map();
    }
    if (typeof note.quickRevisions.set === "function") {
      note.quickRevisions.set(targetDuration, quickRevision);
    } else {
      note.quickRevisions[targetDuration] = quickRevision;
    }
    await note.save();

    return res.json({
      success: true,
      quickRevision,
      cached: false
    });
  } catch (error) {
    console.error("getOrGenerateQuickRevision error:", error);
    return res.status(500).json({
      message: error.message || "Failed to generate quick revision sheet."
    });
  }
};

/**
 * Phase 5 Feature 1 Controller: Get or Generate AI Flashcards
 * GET or POST /api/notes/:noteId/flashcards or /api/ai/notes/:noteId/flashcards
 */
export const getOrGenerateFlashcards = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const forceRefresh =
      req.query.refresh === "true" ||
      req.body.refresh === true ||
      req.body.forceRefresh === true;
    const count = parseInt(req.query.count || req.body.count || 10, 10);
    const topic = req.query.topic || req.body.topic || "";

    const note = await Note.findById(noteId);
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    // Return cached flashcards if available and not force-refreshing
    if (
      !forceRefresh &&
      note.studyTools &&
      Array.isArray(note.studyTools.flashcards) &&
      note.studyTools.flashcards.length > 0
    ) {
      return res.json({
        success: true,
        flashcards: note.studyTools.flashcards,
        cached: true
      });
    }

    let content = (note.textContent || "").trim();
    if (!content && note.fileName) {
      const pdfPath = resolvePdfPath(note.fileName);
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          content = await extractPdfText(pdfPath);
          if (content) {
            note.textContent = content;
            await note.save().catch(() => {});
          }
        } catch (err) {
          console.warn("PDF extraction warning in getOrGenerateFlashcards:", err.message);
        }
      }
    }

    if (!content && note.description) {
      content = note.description.trim();
    }

    if (!content || content.length < 20) {
      return res.status(400).json({
        message:
          "This note does not have sufficient readable text to generate flashcards."
      });
    }

    const flashcards = await generateFlashcards(content, note.title, { count, topic });

    if (!note.studyTools) {
      note.studyTools = { flashcards: [], quiz: [], keyTakeaways: [] };
    }
    note.studyTools.flashcards = flashcards;
    await note.save();

    return res.json({
      success: true,
      flashcards,
      cached: false
    });
  } catch (error) {
    console.error("getOrGenerateFlashcards error:", error);
    return res.status(500).json({
      message: error.message || "Failed to generate AI flashcards."
    });
  }
};

/**
 * Phase 5 Feature 2 Controller: Save custom / updated flashcards
 * PUT or POST /api/notes/:noteId/flashcards/save
 */
export const saveNoteFlashcards = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const { flashcards } = req.body;

    if (!Array.isArray(flashcards)) {
      return res.status(400).json({ message: "An array of flashcards is required." });
    }

    const note = await Note.findById(noteId);
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    if (!note.studyTools) {
      note.studyTools = { flashcards: [], quiz: [], keyTakeaways: [] };
    }

    const sanitized = flashcards
      .filter((c) => c && c.question && c.answer)
      .map((c) => ({
        question: String(c.question).trim(),
        answer: String(c.answer).trim()
      }));

    note.studyTools.flashcards = sanitized;
    await note.save();

    return res.json({
      success: true,
      message: "Flashcard set saved successfully.",
      flashcards: note.studyTools.flashcards
    });
  } catch (error) {
    console.error("saveNoteFlashcards error:", error);
    return res.status(500).json({
      message: error.message || "Failed to save flashcards."
    });
  }
};
