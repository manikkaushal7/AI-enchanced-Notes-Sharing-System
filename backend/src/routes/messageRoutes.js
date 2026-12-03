import express from "express";
import {
  getConversations,
  getMessagesWithUser,
  sendMessage
} from "../controllers/messageController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/conversations/list", protect, getConversations);
router.get("/:userId", protect, getMessagesWithUser);
router.post("/:userId", protect, sendMessage);

export default router;
