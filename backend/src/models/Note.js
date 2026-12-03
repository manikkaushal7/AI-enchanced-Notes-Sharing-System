import mongoose from "mongoose";

const noteSchema = new mongoose.Schema(
  {
    uploader: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      default: ""
    },
    uploadMode: {
      type: String,
      enum: ["simple", "quick"],
      default: "simple"
    },
    fileType: {
      type: String,
      enum: ["pdf", "image", "assignment", "text", "other"],
      default: "other"
    },
    textContent: {
      type: String,
      default: ""
    },
    fileName: {
      type: String,
      default: ""
    },
    originalName: {
      type: String,
      default: ""
    },
    mimeType: {
      type: String,
      default: ""
    },
    fileUrl: {
      type: String,
      default: ""
    },
    size: {
      type: Number,
      default: 0
    },

    summary: {
      type: String,
      default: ""
    },

    quickSummary: {
      type: String,
      default: ""
    },

    detailedSummary: {
      type: String,
      default: ""
    },

    keyPoints: {
      type: [String],
      default: []
    },

    importantDefinitions: [
      {
        term: { type: String, default: "" },
        definition: { type: String, default: "" }
      }
    ],

    importantTopics: {
      type: [String],
      default: []
    },

    formulas: {
      type: [String],
      default: []
    },

    keywords: {
      type: [String],
      default: []
    },

    semanticKeywords: {
      type: [String],
      default: []
    },

    semanticEmbedding: {
      type: [Number],
      default: undefined,
      select: false
    },

    aiProcessed: {
      type: Boolean,
      default: false
    },

    aiProcessedAt: {
      type: Date
    },
    studyTools: {
      flashcards: [
        {
          question: { type: String, default: "" },
          answer: { type: String, default: "" }
        }
      ],
      quiz: [
        {
          question: { type: String, default: "" },
          options: [{ type: String }],
          correctIndex: { type: Number, default: 0 },
          explanation: { type: String, default: "" }
        }
      ],
      keyTakeaways: [{ type: String }]
    },
    studyGuide: {
      generatedAt: { type: Date },
      overview: { type: String, default: "" },
      learningObjectives: [{ type: String }],
      mainTopics: [
        {
          title: { type: String, default: "" },
          subtopics: [{ type: String }],
          summary: { type: String, default: "" }
        }
      ],
      importantConcepts: [
        {
          concept: { type: String, default: "" },
          explanation: { type: String, default: "" }
        }
      ],
      keyFacts: [{ type: String }],
      formulas: [
        {
          formula: { type: String, default: "" },
          explanation: { type: String, default: "" },
          variables: { type: String, default: "" }
        }
      ],
      examples: [{ type: String }],
      comparisons: [
        {
          conceptA: { type: String, default: "" },
          conceptB: { type: String, default: "" },
          distinction: { type: String, default: "" }
        }
      ],
      revisionOrder: [{ type: String }],
      selfAssessmentQuestions: [{ type: String }],
      revisionChecklist: [{ type: String }]
    },
    quickRevisions: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: {}
    },
    practiceQuestions: {
      generatedAt: { type: Date },
      difficulty: {
        type: String,
        enum: ["easy", "medium", "hard"],
        default: "medium"
      },
      totalQuestions: { type: Number, default: 0 },
      types: [{ type: String }],
      mcqs: [
        {
          question: { type: String, required: true },
          options: [{ type: String, required: true }],
          correctAnswer: { type: String, required: true },
          explanation: { type: String, default: "" },
          topic: { type: String, default: "" }
        }
      ],
      shortAnswer: [
        {
          question: { type: String, required: true },
          expectedAnswer: { type: String, required: true },
          explanation: { type: String, default: "" },
          topic: { type: String, default: "" }
        }
      ],
      longAnswer: [
        {
          question: { type: String, required: true },
          expectedAnswer: { type: String, required: true },
          explanation: { type: String, default: "" },
          topic: { type: String, default: "" }
        }
      ]
    },
    likes: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
      }
    ]
  },
  { timestamps: true }
);

const Note = mongoose.model("Note", noteSchema);

export default Note;
