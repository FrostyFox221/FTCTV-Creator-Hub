import { useState, useCallback } from "react";
import type { UppyFile } from "@uppy/core";
import { getUploadAuthorization } from "./auth";
import { MAX_UPLOAD_BYTES } from "./limits";

interface UploadMetadata {
  name: string;
  size: number;
  contentType: string;
}

interface UploadResponse {
  uploadURL: string;
  objectPath: string;
  metadata: UploadMetadata;
}

interface UseUploadOptions {
  /** Base path where object storage routes are mounted (default: "/api/storage") */
  basePath?: string;
  onSuccess?: (response: UploadResponse) => void;
  onError?: (error: Error) => void;
}

async function requestUploadUrl(
  basePath: string,
  file: { name: string; size: number | null; type?: string },
): Promise<UploadResponse> {
  const size = file.size ?? 0;
  if (size <= 0) throw new Error("Не удалось определить размер файла.");
  if (size > MAX_UPLOAD_BYTES) throw new Error("Максимальный размер файла — 5 ГБ.");
  const authorization = getUploadAuthorization();
  const response = await fetch(`${basePath}/uploads/request-url`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: JSON.stringify({
      name: file.name,
      size,
      contentType: file.type || "application/octet-stream",
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || "Не удалось подготовить загрузку файла.");
  }
  return response.json();
}

function uploadToStorage(
  file: Blob,
  uploadURL: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", uploadURL);
    request.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    const authorization = getUploadAuthorization();
    if (authorization) request.setRequestHeader("Authorization", authorization);
    request.upload.onprogress = event => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve();
        return;
      }
      let message = "Не удалось загрузить файл в хранилище.";
      try { message = JSON.parse(request.responseText).error || message; } catch { /* keep fallback */ }
      reject(new Error(message));
    };
    request.onerror = () => reject(new Error("Ошибка сети при загрузке файла."));
    request.onabort = () => reject(new Error("Загрузка файла отменена."));
    request.send(file);
  });
}

/**
 * Upload files directly to local storage using a streaming PUT request.
 * The server streams to disk and never buffers a multi-gigabyte file in RAM.
 */
export function useUpload(options: UseUploadOptions = {}) {
  const basePath = options.basePath ?? "/api/storage";
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [progress, setProgress] = useState(0);

  const uploadFile = useCallback(
    async (file: File): Promise<UploadResponse | null> => {
      setIsUploading(true);
      setError(null);
      setProgress(0);
      try {
        setProgress(2);
        const uploadResponse = await requestUploadUrl(basePath, file);
        setProgress(5);
        await uploadToStorage(file, uploadResponse.uploadURL, fraction => {
          setProgress(Math.min(99, 5 + Math.round(fraction * 94)));
        });
        setProgress(100);
        options.onSuccess?.(uploadResponse);
        return uploadResponse;
      } catch (err) {
        const uploadError = err instanceof Error ? err : new Error("Upload failed");
        setError(uploadError);
        options.onError?.(uploadError);
        return null;
      } finally {
        setIsUploading(false);
      }
    },
    [basePath, options]
  );

  const getUploadParameters = useCallback(
    async (
      file: UppyFile<Record<string, unknown>, Record<string, unknown>>
    ): Promise<{
      method: "PUT";
      url: string;
      headers?: Record<string, string>;
    }> => {
      const response = await requestUploadUrl(basePath, file);
      const authorization = getUploadAuthorization();
      return {
        method: "PUT",
        url: response.uploadURL,
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          ...(authorization ? { Authorization: authorization } : {}),
        },
      };
    },
    [basePath]
  );

  return { uploadFile, getUploadParameters, isUploading, error, progress };
}
