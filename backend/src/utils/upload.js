import fs from "fs";
import path from "path";
import multer from "multer";

const createStorage = (targetDir) => {
  fs.mkdirSync(targetDir, { recursive: true });

  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, targetDir);
    },
    filename: (_req, file, cb) => {
      const safeName = file.originalname.replace(/\s+/g, "-");
      cb(null, `${Date.now()}-${safeName}`);
    }
  });
};

const noteStorage = createStorage(path.resolve("uploads/files"));
const avatarStorage = createStorage(path.resolve("uploads/avatars"));

export const upload = multer({
  storage: noteStorage,
  limits: {
    fileSize: 20 * 1024 * 1024
  }
});

export const uploadAvatar = multer({
  storage: avatarStorage,
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("Profile photo must be an image file."));
      return;
    }

    cb(null, true);
  }
});
