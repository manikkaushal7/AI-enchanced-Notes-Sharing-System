import http from "http";
import dotenv from "dotenv";
import app from "./app.js";
import { connectDb } from "./config/db.js";
import { setIoInstance } from "./controllers/messageController.js";
import { createSocketServer } from "./socket/socketServer.js";


import fs from "fs";
import path from "path";

if (fs.existsSync(path.resolve("backend/.env"))) {
  dotenv.config({ path: path.resolve("backend/.env") });
} else {
  dotenv.config();
}

const port = process.env.PORT || 5000;
const server = http.createServer(app);

const io = createSocketServer(server);
setIoInstance(io);

connectDb()
  .then(() => {
    server.listen(port, () => {
      console.log(`Server running on port ${port}`);
    });
  })
  .catch((error) => {
    console.error("Server failed to start:", error.message);
    process.exit(1);
  });
