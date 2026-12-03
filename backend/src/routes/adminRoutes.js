import express from "express";
import {
  deleteAdminNote,
  deleteAdminUser,
  getAdminOverview
} from "../controllers/adminController.js";
import { adminOnly, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect, adminOnly);
router.get("/overview", getAdminOverview);
router.delete("/notes/:noteId", deleteAdminNote);
router.delete("/users/:userId", deleteAdminUser);

export default router;
