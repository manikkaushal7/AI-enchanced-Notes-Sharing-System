import mongoose from "mongoose";

const messageItemSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true
    },
    content: {
      type: String,
      required: true,
      trim: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const noteConversationSchema = new mongoose.Schema(
  {
    noteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Note",
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    title: {
      type: String,
      default: "Discussion"
    },
    messages: [messageItemSchema]
  },
  { timestamps: true }
);

// Compound index for fast lookup of a user's conversations on a specific note
noteConversationSchema.index({ noteId: 1, userId: 1, updatedAt: -1 });

const NoteConversation = mongoose.model("NoteConversation", noteConversationSchema);

export default NoteConversation;
