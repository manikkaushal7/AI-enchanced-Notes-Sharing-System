import express from "express";
import {
  getUserProfile,
  getTopLikedUsers,
  searchUsers,
  toggleFollowUser,
  updateCurrentUser
} from "../controllers/userController.js";
import { protect } from "../middleware/authMiddleware.js";
import { uploadAvatar } from "../utils/upload.js";

const router = express.Router();

router.get("/search", protect, searchUsers);
router.get("/leaderboard", protect, getTopLikedUsers);
router.put("/me", protect, uploadAvatar.single("photo"), updateCurrentUser);
router.get("/:id", protect, getUserProfile);
router.post("/:id/follow", protect, toggleFollowUser);

export default router;
