import fs from "fs";
import path from "path";
import Message from "../models/Message.js";
import Note from "../models/Note.js";
import User from "../models/User.js";

const removeFileIfExists = (fileUrl) => {
  if (!fileUrl) {
    return;
  }

  const relativePath = fileUrl.replace(/^\/+/, "").replace(/\//g, path.sep);
  const filePath = path.resolve(relativePath);

  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

export const getAdminOverview = async (_req, res) => {
  try {
    const [users, notes] = await Promise.all([
      User.find().select("-password").sort({ createdAt: -1 }),
      Note.find().populate("uploader", "fullName username email role").sort({ createdAt: -1 })
    ]);

    return res.json({
      counts: {
        users: users.length,
        notes: notes.length
      },
      users,
      notes
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const deleteAdminNote = async (req, res) => {
  try {
    const note = await Note.findById(req.params.noteId);

    if (!note) {
      return res.status(404).json({ message: "Published item not found." });
    }

    removeFileIfExists(note.fileUrl);
    await note.deleteOne();

    return res.json({ message: "Published item removed." });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const deleteAdminUser = async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.userId);

    if (!targetUser) {
      return res.status(404).json({ message: "User not found." });
    }

    if (String(req.user._id) === String(targetUser._id)) {
      return res.status(400).json({ message: "Admin cannot delete their own account here." });
    }

    const userNotes = await Note.find({ uploader: targetUser._id });
    userNotes.forEach((note) => removeFileIfExists(note.fileUrl));

    await Promise.all([
      Note.deleteMany({ uploader: targetUser._id }),
      Message.deleteMany({
        $or: [{ sender: targetUser._id }, { recipient: targetUser._id }]
      }),
      User.updateMany(
        {},
        {
          $pull: {
            followers: targetUser._id,
            following: targetUser._id
          }
        }
      )
    ]);

    await targetUser.deleteOne();

    return res.json({ message: "User and related published items removed." });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
