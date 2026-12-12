import { Router, type IRouter, type Request, type Response } from "express";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  localStorageService,
} from "../lib/objectStorage";
import { requireUploadAuth } from "../lib/upload-auth";
import {
  EmptyUploadError,
  getDeclaredUploadSize,
  getSafeFileExtension,
  MAX_UPLOAD_BYTES,
  streamUploadToFile,
  UploadTooLargeError,
} from "../lib/stream-upload";

const router: IRouter = Router();
const UPLOAD_DIR = path.join(process.cwd(), "uploads");

/**
 * POST /storage/uploads/request-url
 * Create an upload ID and a direct streaming PUT URL.
 */
router.post("/storage/uploads/request-url", requireUploadAuth, async (req: Request, res: Response) => {
  try {
    const { name, size, contentType } = req.body ?? {};
    if (typeof name !== "string" || !name.trim() || !Number.isSafeInteger(size) || size <= 0) {
      res.status(400).json({ error: "A file name and positive file size are required." });
      return;
    }
    if (size > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: "File too large (max 5 GB)." });
      return;
    }

    await mkdir(UPLOAD_DIR, { recursive: true });
    const { objectId, objectPath } = await localStorageService.generateUploadId();
    const extension = getSafeFileExtension(name);
    const query = extension ? `?ext=${encodeURIComponent(extension)}` : "";
    const uploadURL = `/api/storage/put/${objectId}${query}`;

    res.json({
      uploadURL,
      objectPath,
      metadata: { name, size, contentType: typeof contentType === "string" ? contentType : "application/octet-stream" },
    });
  } catch (error) {
    req.log.error({ err: error }, "Error generating upload URL");
    res.status(500).json({ error: "Failed to generate upload URL" });
  }
});

/**
 * PUT /storage/put/:objectId — streams the raw file to disk without buffering it in RAM.
 */
router.put("/storage/put/:objectId", requireUploadAuth, async (req: Request, res: Response) => {
  try {
    const objectId = req.params.objectId as string;
    if (!/^[\da-f-]{36}$/i.test(objectId)) {
      res.status(400).json({ error: "Invalid object ID" });
      return;
    }
    const rawExtension = typeof req.query.ext === "string" ? req.query.ext : "";
    if (rawExtension && !/^\.[a-z0-9]{1,12}$/i.test(rawExtension)) {
      res.status(400).json({ error: "Invalid file extension" });
      return;
    }

    const declaredSize = getDeclaredUploadSize(req.headers["content-length"]);
    const filePath = path.join(UPLOAD_DIR, `${objectId}${rawExtension.toLowerCase()}`);
    const size = await streamUploadToFile(req, filePath, declaredSize);
    res.status(200).json({ ok: true, size });
  } catch (error) {
    if (error instanceof UploadTooLargeError) {
      res.status(413).json({ error: error.message });
      return;
    }
    if (error instanceof EmptyUploadError) {
      res.status(400).json({ error: error.message });
      return;
    }
    req.log.error({ err: error }, "Error saving uploaded file");
    res.status(500).json({ error: "Upload failed" });
  }
});

function sendStoredFile(req: Request, res: Response, fileName: string, cacheMaxAge: string) {
  const filePath = path.join(UPLOAD_DIR, fileName);
  res.setHeader("Content-Type", localStorageService.getMimeType(fileName));
  res.setHeader("Cache-Control", cacheMaxAge);
  res.sendFile(filePath, { acceptRanges: true }, (error) => {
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
    req.log.error({ err: error }, "Error streaming stored file");
    res.status(500).json({ error: "Failed to serve file" });
  });
}

/** Stream large objects from disk and support byte-range video playback. */
router.get("/storage/objects/*path", async (req: Request, res: Response) => {
  try {
    const raw = req.params.path;
    const objectName = Array.isArray(raw) ? raw.join("/") : raw;
    if (!objectName || objectName.includes("..")) {
      res.status(400).json({ error: "Invalid path" });
      return;
    }
    const resolvedName = await localStorageService.resolveFileName(objectName);
    if (!resolvedName) {
      res.status(404).json({ error: "File not found" });
      return;
    }
    sendStoredFile(req, res, resolvedName, "public, max-age=86400");
  } catch (error) {
    req.log.error({ err: error }, "Error serving object");
    res.status(500).json({ error: "Failed to serve file" });
  }
});

/** Public alias used by existing object URLs. */
router.get("/storage/public-objects/*filePath", async (req: Request, res: Response) => {
  try {
    const raw = req.params.filePath;
    const objectName = Array.isArray(raw) ? raw.join("/") : raw;
    if (!objectName || objectName.includes("..")) {
      res.status(400).json({ error: "Invalid path" });
      return;
    }
    const resolvedName = await localStorageService.resolveFileName(objectName);
    if (!resolvedName) {
      res.status(404).json({ error: "File not found" });
      return;
    }
    sendStoredFile(req, res, resolvedName, "public, max-age=86400");
  } catch (error) {
    req.log.error({ err: error }, "Error serving public object");
    res.status(500).json({ error: "Failed to serve file" });
  }
});

export default router;
