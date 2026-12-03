import fs from "fs";
import Note from "../models/Note.js";
import path from "path";
import { extractPdfText } from "../services/pdfService.js";
import {
  generateSummary,
  generateSummaryAndKeywords,
  generateStructuredNoteAI,
  generateNoteQuestions
} from "../services/geminiService.js";
import {
  hybridSearchNotes,
  findRelatedNotes
} from "../services/searchService.js";

const resolvePdfPath = (fileName) => {
  if (!fileName) return null;
  const p1 = path.resolve("backend/uploads/files", fileName);
  if (fs.existsSync(p1)) return p1;
  const p2 = path.resolve("uploads/files", fileName);
  if (fs.existsSync(p2)) return p2;
  return p2;
};

const detectFileType = (mimeType = "", originalName = "") => {
  const lowerMime = mimeType.toLowerCase();
  const lowerName = originalName.toLowerCase();

  if (lowerMime.includes("pdf") || lowerName.endsWith(".pdf")) {
    return "pdf";
  }

  if (lowerMime.startsWith("image/")) {
    return "image";
  }

  if (lowerMime.includes("text") || lowerName.endsWith(".txt")) {
    return "text";
  }

  if (lowerName.includes("assignment")) {
    return "assignment";
  }

  return "other";
};

export const createNote = async (req, res) => {
  try {
    const { title, description, uploadMode = "simple", textContent = "" } = req.body;
    let normalizedTextContent = textContent.trim();
    console.log("Extracted Text:");
console.log(normalizedTextContent.substring(0, 500));

    if (
      req.file &&
      detectFileType(req.file.mimetype, req.file.originalname) === "pdf"
    ) {
      try {
        const pdfPath = path.resolve("uploads/files", req.file.filename);

        normalizedTextContent = await extractPdfText(pdfPath);

        console.log("PDF text extracted successfully");
      } catch (err) {
        console.error("PDF Extraction Error:", err);
      }
    }



    const normalizedTitle = uploadMode === "quick" ? "quick" : title?.trim();

    if (!normalizedTitle) {
      return res.status(400).json({ message: "Title is required." });
    }

    if (uploadMode === "simple" && !req.file && !normalizedTextContent) {
      return res
        .status(400)
        .json({ message: "Upload requires a file or text content." });
    }

    if (uploadMode === "quick" && !req.file && !normalizedTextContent) {
      return res
        .status(400)
        .json({ message: "Quick upload requires a file or text content." });
    }
    let quickSummary = "";
    let detailedSummary = "";
    let keyPoints = [];
    let importantDefinitions = [];
    let importantTopics = [];
    let formulas = [];
    let aiProcessed = false;
    let aiProcessedAt = null;

    if (normalizedTextContent.length > 50) {
      try {
        const aiResult = await generateStructuredNoteAI(normalizedTextContent, normalizedTitle);
        quickSummary = aiResult.quickSummary || "";
        detailedSummary = aiResult.detailedSummary || "";
        keyPoints = aiResult.keyPoints || [];
        importantDefinitions = aiResult.importantDefinitions || [];
        importantTopics = aiResult.importantTopics || [];
        formulas = aiResult.formulas || [];
        aiProcessed = Boolean(quickSummary || detailedSummary);
        if (aiProcessed) aiProcessedAt = new Date();
      } catch (err) {
        console.log("Automatic AI Generation Error on upload:", err.message);
      }
    }

    const note = await Note.create({
      summary: quickSummary || detailedSummary,
      quickSummary,
      detailedSummary,
      keyPoints,
      importantDefinitions,
      importantTopics,
      formulas,
      keywords: importantTopics,
      aiProcessed,
      aiProcessedAt,
      uploader: req.user._id,
      title: normalizedTitle,
      description,
      uploadMode,
      textContent: normalizedTextContent,
      fileType: detectFileType(req.file?.mimetype, req.file?.originalname),
      fileName: req.file?.filename || "",
      originalName: req.file?.originalname || "",
      mimeType: req.file?.mimetype || "",
      fileUrl: req.file ? `/uploads/files/${req.file.filename}` : "",
      size: req.file?.size || 0
    });

    const populatedNote = await Note.findById(note._id).populate(
      "uploader",
      "fullName username email photoUrl"
    );

    return res.status(201).json(populatedNote);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getNotes = async (req, res) => {
  try {
    const q = req.query.q?.trim() || "";
    const sort = req.query.sort || "relevance";

    const allNotes = await Note.find()
      .populate("uploader", "fullName username email photoUrl")
      .sort({ createdAt: -1 });

    if (!q) {
      return res.json(allNotes);
    }

    // Hybrid Semantic & Keyword Search
    const searchResults = hybridSearchNotes(allNotes, q, { sort });
    const rankedNotes = searchResults.map((item) => item.note);

    return res.json(rankedNotes);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

/**
 * Phase 6: Semantic Search Endpoint with Match Reasons & Relevance Percentages
 * GET /api/notes/search?q=...&filter=...&sort=...
 */
export const semanticSearchNotes = async (req, res) => {
  try {
    const q = req.query.q?.trim() || "";
    const filter = req.query.filter || "all";
    const sort = req.query.sort || "relevance";
    const limit = parseInt(req.query.limit, 10) || 30;

    let mongoFilter = {};
    if (filter === "my" && req.user?._id) {
      mongoFilter.uploader = req.user._id;
    } else if (filter === "pdf") {
      mongoFilter.$or = [{ fileType: "pdf" }, { fileName: { $regex: /\.pdf$/i } }];
    } else if (filter === "text") {
      mongoFilter.$or = [{ fileType: "text" }, { fileType: "assignment" }, { fileName: "" }];
    } else if (filter === "ai") {
      mongoFilter.$or = [{ aiProcessed: true }, { summary: { $ne: "" } }];
    }

    const notes = await Note.find(mongoFilter)
      .populate("uploader", "fullName username email photoUrl")
      .sort({ createdAt: -1 });

    const searchResults = hybridSearchNotes(notes, q, { sort });
    const limitedResults = searchResults.slice(0, limit);

    return res.json({
      success: true,
      query: q,
      filter,
      sort,
      total: limitedResults.length,
      results: limitedResults.map((item) => ({
        note: item.note,
        relevancePercent: item.relevancePercent,
        matchReason: item.matchReason,
        allReasons: item.allReasons,
        matchedConcept: item.matchedConcept,
        snippet: item.snippet
      }))
    });
  } catch (error) {
    console.error("semanticSearchNotes error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to execute semantic search."
    });
  }
};

/**
 * Phase 6: Related Notes Recommendations
 * GET /api/notes/:noteId/related
 */
export const getRelatedNotes = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const limit = parseInt(req.query.limit, 10) || 5;

    const targetNote = await Note.findById(noteId).populate(
      "uploader",
      "fullName username email photoUrl"
    );

    if (!targetNote) {
      return res.status(404).json({ success: false, message: "Note not found." });
    }

    const allNotes = await Note.find({ _id: { $ne: noteId } })
      .populate("uploader", "fullName username email photoUrl")
      .sort({ createdAt: -1 });

    const recommendations = findRelatedNotes(targetNote, allNotes, limit);

    return res.json({
      success: true,
      targetNoteId: noteId,
      targetTitle: targetNote.title,
      total: recommendations.length,
      relatedNotes: recommendations
    });
  } catch (error) {
    console.error("getRelatedNotes error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to load related notes."
    });
  }
};

export const toggleNoteLike = async (req, res) => {
  try {
    const note = await Note.findById(req.params.noteId).populate(
      "uploader",
      "fullName username email photoUrl"
    );

    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    const userId = String(req.user._id);
    const existingLikeIndex = note.likes.findIndex((id) => String(id) === userId);

    if (existingLikeIndex >= 0) {
      note.likes.splice(existingLikeIndex, 1);
    } else {
      note.likes.push(req.user._id);
    }

    await note.save();

    return res.json(note);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

/**
 * Phase 1: Process Note with Gemini AI
 * Extracts PDF text (if not cached), generates structured summary & key points, saves to MongoDB.
 */
export const processNoteAI = async (req, res) => {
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

    // If textContent is empty, attempt to extract from PDF file on disk
    if (!content && note.fileName) {
      const pdfPath = resolvePdfPath(note.fileName);
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          content = await extractPdfText(pdfPath);
          if (content) {
            note.textContent = content;
          }
        } catch (extractErr) {
          console.error("PDF text extraction error during ai-process:", extractErr.message);
        }
      }
    }

    // Fall back to description if short note
    if (!content && note.description) {
      content = note.description.trim();
    }

    if (!content || content.length < 20) {
      return res.status(400).json({
        message:
          "This note does not have readable text content. Scanned or image-only PDFs without an embedded text layer cannot be analyzed."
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
    console.error("processNoteAI error:", error);
    return res.status(500).json({
      message: error.message || "Failed to process note with Gemini AI."
    });
  }
};

/**
 * Phase 2: Generate AI practice questions & quiz
 * Validates count, difficulty, types; calls Gemini; stores on note model; returns structured questions.
 */
export const generateQuestions = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const { numberOfQuestions = 10, difficulty = "medium", types = ["mcq"] } = req.body;

    // Validate numberOfQuestions
    const count = parseInt(numberOfQuestions, 10);
    if (isNaN(count) || count < 1 || count > 25) {
      return res.status(400).json({
        message: "Number of questions must be between 1 and 25 (e.g. 5, 10, 15, 20)."
      });
    }

    // Validate difficulty
    const normalizedDifficulty = String(difficulty).toLowerCase();
    if (!["easy", "medium", "hard"].includes(normalizedDifficulty)) {
      return res.status(400).json({
        message: "Difficulty must be one of: 'easy', 'medium', or 'hard'."
      });
    }

    // Validate types
    if (!Array.isArray(types) || types.length === 0) {
      return res.status(400).json({
        message: "Please select at least one question type (MCQs, Short Answer, or Long Answer)."
      });
    }

    const normalizedTypes = [];
    for (const t of types) {
      const lower = String(t).trim().toLowerCase();
      if (lower === "mcq" || lower === "mcqs") normalizedTypes.push("mcq");
      else if (lower === "short" || lower === "shortanswer" || lower === "short_answer") normalizedTypes.push("short");
      else if (lower === "long" || lower === "longanswer" || lower === "long_answer") normalizedTypes.push("long");
    }
    const validTypes = Array.from(new Set(normalizedTypes));

    if (validTypes.length === 0) {
      return res.status(400).json({
        message: "Invalid question types provided. Allowed types: 'mcq', 'short', 'long'."
      });
    }

    const note = await Note.findById(noteId).populate(
      "uploader",
      "fullName username email photoUrl"
    );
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
        } catch (extractErr) {
          console.error("PDF re-extraction error:", extractErr.message);
        }
      }
    }

    if (!content && note.description) {
      content = note.description.trim();
    }

    // Fall back to existing Phase 1 AI context if raw text is unavailable or short
    if (!content || content.length < 20) {
      const aiContextParts = [
        note.detailedSummary,
        note.quickSummary,
        note.summary,
        note.keyPoints?.length ? `Key Points:\n- ${note.keyPoints.join("\n- ")}` : "",
        note.importantDefinitions?.length
          ? `Important Definitions:\n- ${note.importantDefinitions.map((d) => `${d.term}: ${d.definition}`).join("\n- ")}`
          : "",
        note.importantTopics?.length ? `Key Topics: ${note.importantTopics.join(", ")}` : ""
      ].filter(Boolean);

      if (aiContextParts.length > 0) {
        content = aiContextParts.join("\n\n");
      }
    }

    if (!content || content.length < 20) {
      return res.status(400).json({
        message: "This note does not have enough readable text content or an existing AI summary to generate practice questions. Try clicking 'Generate AI Summary' first or upload a readable note."
      });
    }

    const result = await generateNoteQuestions(content, note.title, {
      numberOfQuestions: count,
      difficulty: normalizedDifficulty,
      types: validTypes
    });

    note.practiceQuestions = {
      generatedAt: new Date(),
      difficulty: normalizedDifficulty,
      totalQuestions: (result.mcqs?.length || 0) + (result.shortAnswer?.length || 0) + (result.longAnswer?.length || 0),
      types: validTypes,
      mcqs: result.mcqs || [],
      shortAnswer: result.shortAnswer || [],
      longAnswer: result.longAnswer || []
    };

    await note.save();

    return res.json(note);
  } catch (error) {
    console.error("generateQuestions error:", error);
    return res.status(500).json({
      message: error.message || "Failed to generate AI questions."
    });
  }
};

/**
 * Phase 2: Retrieve cached practice questions for a note
 */
export const getNoteQuestions = async (req, res) => {
  try {
    const noteId = req.params.noteId || req.params.id;
    const note = await Note.findById(noteId).select("practiceQuestions title");
    if (!note) {
      return res.status(404).json({ message: "Note not found." });
    }

    return res.json({
      success: true,
      practiceQuestions: note.practiceQuestions || null
    });
  } catch (error) {
    console.error("getNoteQuestions error:", error);
    return res.status(500).json({ message: error.message || "Failed to load questions." });
  }
};
