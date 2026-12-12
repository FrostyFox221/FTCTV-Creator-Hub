import { createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { Transform, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024;

export class UploadTooLargeError extends Error {
  constructor() {
    super("File too large (max 5 GB)");
    this.name = "UploadTooLargeError";
  }
}

export class EmptyUploadError extends Error {
  constructor() {
    super("Empty file upload");
    this.name = "EmptyUploadError";
  }
}

export function getDeclaredUploadSize(value: string | string[] | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value) || !/^\d+$/.test(value)) throw new Error("Invalid Content-Length");
  const size = Number(value);
  if (!Number.isSafeInteger(size) || size < 0) throw new Error("Invalid Content-Length");
  return size;
}

export function getSafeFileExtension(fileName: string): string {
  const extension = path.extname(path.basename(fileName)).toLowerCase();
  return /^\.[a-z0-9]{1,12}$/.test(extension) ? extension : "";
}

export async function streamUploadToFile(
  source: Readable,
  destination: string,
  declaredSize?: number,
  maxBytes = MAX_UPLOAD_BYTES,
): Promise<number> {
  if (declaredSize !== undefined && declaredSize > maxBytes) throw new UploadTooLargeError();

  const temporaryPath = `${destination}.${randomUUID()}.part`;
  let receivedBytes = 0;
  const sizeGuard = new Transform({
    transform(chunk: Buffer | string, _encoding, callback) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      receivedBytes += buffer.length;
      if (receivedBytes > maxBytes) callback(new UploadTooLargeError());
      else callback(null, buffer);
    },
  });

  try {
    await mkdir(path.dirname(destination), { recursive: true });
    await pipeline(source, sizeGuard, createWriteStream(temporaryPath, { flags: "wx" }));
    if (receivedBytes === 0) throw new EmptyUploadError();
    await rename(temporaryPath, destination);
    return receivedBytes;
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(() => undefined);
    throw error;
  }
}
