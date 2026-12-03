import fs from "fs";
import path from "path";
import Note from "../models/Note.js";
import User from "../models/User.js";
import { sendTransactionalEmail } from "../utils/mailer.js";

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

export const searchUsers = async (req, res) => {
  try {
    const q = req.query.q?.trim() || "";

    const users = await User.find({
      $and: [
        { _id: { $ne: req.user._id } },
        q
          ? {
              $or: [
                { fullName: { $regex: q, $options: "i" } },
                { username: { $regex: q, $options: "i" } },
                { email: { $regex: q, $options: "i" } }
              ]
            }
          : {}
      ]
    })
      .select("-password")
      .sort({ createdAt: -1 })
      .limit(20);

    return res.json(users);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getUserProfile = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password");

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    return res.json(user);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const updateCurrentUser = async (req, res) => {
  try {
    const { fullName, username, bio } = req.body;
    const currentUser = await User.findById(req.user._id);

    if (!currentUser) {
      return res.status(404).json({ message: "User not found." });
    }

    const normalizedUsername = username?.trim().toLowerCase();

    if (!fullName?.trim() || !normalizedUsername) {
      return res.status(400).json({ message: "Full name and username are required." });
    }

    const usernameOwner = await User.findOne({
      username: normalizedUsername,
      _id: { $ne: currentUser._id }
    });

    if (usernameOwner) {
      return res.status(400).json({ message: "Username is already taken." });
    }

    if (req.file) {
      removeFileIfExists(currentUser.photoUrl);
      currentUser.photoUrl = `/uploads/avatars/${req.file.filename}`;
    }

    currentUser.fullName = fullName.trim();
    currentUser.username = normalizedUsername;
    currentUser.bio = bio?.trim() || "";

    await currentUser.save();

    return res.json(currentUser.toObject());
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getTopLikedUsers = async (_req, res) => {
  try {
    const leaderboard = await Note.aggregate([
      {
        $group: {
          _id: "$uploader",
          totalPosts: { $sum: 1 },
          totalLikes: { $sum: { $size: { $ifNull: ["$likes", []] } } }
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user"
        }
      },
      { $unwind: "$user" },
      {
        $project: {
          _id: "$user._id",
          fullName: "$user.fullName",
          username: "$user.username",
          email: "$user.email",
          photoUrl: "$user.photoUrl",
          followersCount: { $size: { $ifNull: ["$user.followers", []] } },
          totalPosts: 1,
          totalLikes: 1
        }
      },
      { $sort: { totalLikes: -1, followersCount: -1, totalPosts: -1, fullName: 1 } },
      { $limit: 5 }
    ]);

    return res.json(leaderboard);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const toggleFollowUser = async (req, res) => {
  try {
    if (String(req.user._id) === req.params.id) {
      return res.status(400).json({ message: "You cannot follow yourself." });
    }

    const currentUser = await User.findById(req.user._id);
    const targetUser = await User.findById(req.params.id);

    if (!targetUser) {
      return res.status(404).json({ message: "User not found." });
    }

    const alreadyFollowing = currentUser.following.some(
      (id) => String(id) === String(targetUser._id)
    );

    if (alreadyFollowing) {
      currentUser.following = currentUser.following.filter(
        (id) => String(id) !== String(targetUser._id)
      );
      targetUser.followers = targetUser.followers.filter(
        (id) => String(id) !== String(currentUser._id)
      );
    } else {
      currentUser.following.push(targetUser._id);
      targetUser.followers.push(currentUser._id);

      sendTransactionalEmail({
        to: targetUser.email,
        subject: `${currentUser.fullName} started following you`,
        htmlContent: `<p>${currentUser.fullName} (@${currentUser.username}) started following you on Notes Sharing.</p>`
      }).catch((error) => console.error("Follow email failed:", error.message));
    }

    await currentUser.save();
    await targetUser.save();

    return res.json({
      message: alreadyFollowing ? "User unfollowed." : "User followed.",
      following: currentUser.following
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
