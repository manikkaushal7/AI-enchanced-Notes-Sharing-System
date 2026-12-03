import Message from "../models/Message.js";
import User from "../models/User.js";
import { getReceiverSocketId } from "../socket/socketServer.js";

let ioInstance;

export const setIoInstance = (io) => {
  ioInstance = io;
};

export const getConversations = async (req, res) => {
  try {
    const messages = await Message.find({
      $or: [{ sender: req.user._id }, { recipient: req.user._id }]
    })
      .sort({ createdAt: -1 })
      .populate("sender recipient", "fullName username");

    const seen = new Set();
    const conversations = [];

    for (const message of messages) {
      const otherUser =
        String(message.sender._id) === String(req.user._id)
          ? message.recipient
          : message.sender;

      if (seen.has(String(otherUser._id))) {
        continue;
      }

      seen.add(String(otherUser._id));
      conversations.push({
        user: otherUser,
        lastMessage: message
      });
    }

    return res.json(conversations);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getMessagesWithUser = async (req, res) => {
  try {
    const otherUser = await User.findById(req.params.userId).select("fullName username");

    if (!otherUser) {
      return res.status(404).json({ message: "User not found." });
    }

    const messages = await Message.find({
      $or: [
        { sender: req.user._id, recipient: req.params.userId },
        { sender: req.params.userId, recipient: req.user._id }
      ]
    })
      .sort({ createdAt: 1 })
      .populate("sender recipient", "fullName username");

    return res.json({ user: otherUser, messages });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const sendMessage = async (req, res) => {
  try {
    const { body } = req.body;

    if (!body?.trim()) {
      return res.status(400).json({ message: "Message body is required." });
    }

    const recipient = await User.findById(req.params.userId).select("_id fullName username");

    if (!recipient) {
      return res.status(404).json({ message: "Recipient not found." });
    }

    const message = await Message.create({
      sender: req.user._id,
      recipient: recipient._id,
      body
    });

    const populatedMessage = await Message.findById(message._id).populate(
      "sender recipient",
      "fullName username"
    );

    const receiverSocketId = getReceiverSocketId(recipient._id);
    if (receiverSocketId && ioInstance) {
      ioInstance.to(receiverSocketId).emit("new-message", populatedMessage);
    }

    return res.status(201).json(populatedMessage);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
