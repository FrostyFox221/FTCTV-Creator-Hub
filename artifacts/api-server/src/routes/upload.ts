import { Router, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { requireUploadAuth } from "../lib/upload-auth";
import {
  EmptyUploadError,
  getDeclaredUploadSize,
  getSafeFileExtension,
  streamUploadToFile,
  UploadTooLargeError,
} from "../lib/stream-upload";

const router = Router();
const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/svg+xml": ".svg",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "application/pdf": ".pdf",
};
const MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".mp4": "video/mp4", ".webm": "video/webm", ".pdf": "application/pdf",
};

/** POST /upload — raw request-body upload streamed to disk (maximum 5 GB). */
router.post("/upload", requireUploadAuth, async (req: Request, res: Response) => {
  const contentTypeHeader = req.headers["content-type"] || "";
  const mimeType = contentTypeHeader.split(";")[0].trim().toLowerCase();
  if (!mimeType.startsWith("image/") && !["video/mp4", "video/webm", "application/pdf"].includes(mimeType)) {
    res.status(400).json({ error: "File type not allowed" });
    return;
  }

  const rawName = typeof req.query.name === "string" ? req.query.name : "upload";
  const name = path.basename(rawName).slice(0, 240) || "upload";
  const extension = getSafeFileExtension(name) || MIME_EXTENSIONS[mimeType] || "";
  const fileName = `${randomUUID()}${extension}`;

  try {
    const declaredSize = getDeclaredUploadSize(req.headers["content-length"]);
    const size = await streamUploadToFile(req, path.join(UPLOAD_DIR, fileName), declaredSize);
    res.json({ url: `/api/uploads/${fileName}`, name, size });
  } catch (error) {
    if (error instanceof UploadTooLargeError) {
      res.status(413).json({ error: error.message });
      return;
    }
    if (error instanceof EmptyUploadError) {
      res.status(400).json({ error: error.message });
      return;
    }
    req.log.error({ err: error }, "Upload failed");
    res.status(500).json({ error: "Upload failed" });
  }
});

/** Stream media from disk and support byte-range playback for large videos. */
router.get("/uploads/:filename", async (req: Request, res: Response) => {
  const filename = req.params.filename as string;
  if (!filename || path.basename(filename) !== filename || filename.includes("..")) {
    res.status(400).json({ error: "Invalid filename" });
    return;
  }

  const extension = path.extname(filename).toLowerCase();
  res.setHeader("Content-Type", MIME_TYPES[extension] || "application/octet-stream");
  res.setHeader("Cache-Control", "public, max-age=604800");
  res.sendFile(path.join(UPLOAD_DIR, filename), { acceptRanges: true }, error => {
    if (!error) return;
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    const status = (error as NodeJS.ErrnoException & { statusCode?: number }).statusCode;
    if (status === 404 || (error as NodeJS.ErrnoException).code === "ENOENT") {
      res.status(404).json({ error: "File not found" });
      return;
    }
    req.log.error({ err: error }, "Failed to stream uploaded file");
    res.status(500).json({ error: "File serving failed" });
  });
});

export default router;
