import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

const onlineUsers = new Map();

export const getReceiverSocketId = (userId) => onlineUsers.get(String(userId));

export const createSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL?.split(",") || ["http://localhost:5173"],
      credentials: true
    }
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error("Missing token"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("_id username fullName");

      if (!user) {
        return next(new Error("User not found"));
      }

      socket.user = user;
      next();
    } catch (error) {
      next(new Error("Socket authentication failed"));
    }
  });

  io.on("connection", (socket) => {
    onlineUsers.set(String(socket.user._id), socket.id);
    io.emit("online-users", Array.from(onlineUsers.keys()));

    socket.on("disconnect", () => {
      onlineUsers.delete(String(socket.user._id));
      io.emit("online-users", Array.from(onlineUsers.keys()));
    });
  });

  return io;
};
