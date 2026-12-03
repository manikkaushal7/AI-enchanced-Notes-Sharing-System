import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { generateToken } from "../utils/generateToken.js";
import { sendTransactionalEmail } from "../utils/mailer.js";

const getAdminEmails = () =>
  (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

export const registerUser = async (req, res) => {
  try {
    const { fullName, username, email, password, bio } = req.body;

    if (!fullName || !username || !email || !password) {
      return res.status(400).json({ message: "Please provide all required fields." });
    }

    const existingUser = await User.findOne({
      $or: [{ email: email.toLowerCase() }, { username: username.toLowerCase() }]
    });

    if (existingUser) {
      return res.status(400).json({ message: "Email or username already exists." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const normalizedEmail = email.toLowerCase();
    const role = getAdminEmails().includes(normalizedEmail) ? "admin" : "user";

    const user = await User.create({
      fullName,
      username,
      email: normalizedEmail,
      bio,
      role,
      password: hashedPassword
    });

    sendTransactionalEmail({
      to: user.email,
      subject: "Welcome to Notes Sharing",
      htmlContent: `<p>Hello ${user.fullName},</p><p>Your account has been created successfully.</p>`
    }).catch((error) => console.error("Register email failed:", error.message));

    return res.status(201).json({
      token: generateToken(user._id),
      user: {
        ...user.toObject(),
        password: undefined
      }
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email?.toLowerCase() });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(400).json({ message: "Invalid credentials." });
    }

    return res.json({
      token: generateToken(user._id),
      user: {
        ...user.toObject(),
        password: undefined
      }
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getCurrentUser = async (req, res) => res.json(req.user);
