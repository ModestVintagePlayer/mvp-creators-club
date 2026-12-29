"use client";

import { useEffect, useRef, useState } from "react";

export type SubmittedUpload = {
  id: string;
  kind: string;
  title: string;
  filename?: string;
  stage?: string;
  mime_type: string;
  status: string;
  review_note?: string | null;
  created_at: string;
  scaled_paid_ad?: boolean;
};

type QueueStatus = "queued" | "uploading" | "done" | "failed" | "cancelled";

type QueueItem = {
  key: string;
  file: File;
  kind: "stills" | "video";
  mimeType: string;
  preview: string;
  progress: number;
  status: QueueStatus;
  message: string;
  warning: string;
  uploadId: string;
};

const ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.jpg,.jpeg,.png,.webp,.mp4,.mov,.webm";
const IMAGE_LIMIT = 25 * 1024 * 1024;
const VIDEO_LIMIT = 500 * 1024 * 1024;

function extensionOf(name: string): string {
  const parts = name.toLowerCase().split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

function detectFile(file: File): { kind: "stills" | "video"; mimeType: string } | null {
  const ext = extensionOf(file.name);
  const type = file.type.trim().toLowerCase();
  if (type === "image/jpeg" || type === "image/png" || type === "image/webp") return { kind: "stills", mimeType: type };
  if (type === "video/mp4" || type === "video/quicktime" || type === "video/webm") return { kind: "video", mimeType: type };
  if (ext === "jpg" || ext === "jpeg") return { kind: "stills", mimeType: "image/jpeg" };
  if (ext === "png") return { kind: "stills", mimeType: "image/png" };
  if (ext === "webp") return { kind: "stills", mimeType: "image/webp" };
  if (ext === "mp4") return { kind: "video", mimeType: "video/mp4" };
  if (ext === "mov") return { kind: "video", mimeType: "video/quicktime" };
  if (ext === "webm") return { kind: "video", mimeType: "video/webm" };
  return null;
}

function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function statusLabel(status: string): string {
  if (status === "approved") return "Approved";
  if (status === "changes") return "Changes requested";
  return "In review";
}

function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    const finish = (duration: number | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      resolve(duration);
    };
    const timer = window.setTimeout(() => finish(null), 3000);
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      finish(Number.isFinite(video.duration) ? video.duration : null);
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    video.src = url;
  });
}

function xhrPost(url: string, body: XMLHttpRequestBodyInit, headers: Record<string, string>, onProgress: (loaded: number) => void, signal: AbortSignal): Promise<{ ok: boolean; status: number; json: { error?: string; id?: string; chunkSize?: number } }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    Object.entries(headers).forEach(([key, value]) => xhr.setRequestHeader(key, value));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded);
    };
    xhr.onload = () => {
      let json: { error?: string; id?: string; chunkSize?: number } = {};
      try {
        json = JSON.parse(xhr.responseText) as typeof json;
      } catch {
        json = {};
      }
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, json });
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.onabort = () => reject(new Error("cancelled"));
    signal.addEventListener("abort", () => xhr.abort());
    xhr.send(body);
  });
}

async function withBackoff<T>(task: () => Promise<T>, signal: AbortSignal): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (signal.aborted) throw new Error("cancelled");
    try {
      const result = await task();
      const status = result && typeof result === "object" && "status" in result ? Number((result as { status: number }).status) : 0;
      if (status === 429 || status >= 500) {
        last = new Error("retry");
        if (attempt === 3) return result;
        await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
        continue;
      }
      return result;
    } catch (error) {
      last = error;
      if (signal.aborted || (error instanceof Error && error.message === "cancelled")) throw error;
      await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
    }
  }
  throw last instanceof Error ? last : new Error("network");
}

export function ContentSubmit({
  stage,
  uploads,
  deliveredAt,
  onUploaded,
}: {
  stage: string;
  uploads: SubmittedUpload[];
  deliveredAt: string | null;
  onUploaded: () => Promise<void> | void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<Record<string, AbortController>>({});
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [messages, setMessages] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState<SubmittedUpload | null>(null);
  const queueRef = useRef(queue);
  queueRef.current = queue;

  const stageUploads = uploads.filter((item) => (item.stage || "s1") === (stage === "s1" ? "s1" : "s2") && item.status !== "changes");
  const photos = stageUploads.filter((item) => item.kind !== "video").length;
  const videos = stageUploads.filter((item) => item.kind === "video").length;
  const [touchPicker, setTouchPicker] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const activeRef = useRef(0);
  const pendingRef = useRef<QueueItem[]>([]);
  const cancelledRef = useRef<Set<string>>(new Set());
  const showStage1 = stage === "s1";
  const showStage2 = stage === "s2";
  const uploading = queue.some((item) => item.status === "uploading" || item.status === "queued");

  useEffect(() => {
    function onLeave(event: BeforeUnloadEvent) {
      if (!queueRef.current.some((item) => item.status === "uploading" || item.status === "queued")) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);

  useEffect(() => {
    setTouchPicker(window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window);
  }, []);

  useEffect(() => {
    setQueue((current) => current.filter((item) => !(item.status === "done" && item.uploadId && uploads.some((upload) => upload.id === item.uploadId))));
  }, [uploads]);

  useEffect(() => {
    if (!preview) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPreview(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  function updateItem(key: string, patch: Partial<QueueItem>) {
    setQueue((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  async function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list);
    const nextMessages: string[] = [];
    const accepted: QueueItem[] = [];
    const seen = new Set(queueRef.current.map((item) => fileKey(item.file)));
    for (const file of incoming) {
      const detected = detectFile(file);
      if (!detected) {
        nextMessages.push(`${file.name}: please choose a JPEG, PNG, WebP, MP4, MOV, or WebM file.`);
        continue;
      }
      const limit = detected.kind === "video" ? VIDEO_LIMIT : IMAGE_LIMIT;
      if (file.size > limit) {
        nextMessages.push(`${file.name}: ${detected.kind === "video" ? "videos must be 500 MB or smaller" : "photos must be 25 MB or smaller"}.`);
        continue;
      }
      const key = fileKey(file);
      if (seen.has(key)) {
        nextMessages.push(`${file.name}: this file is already in the list.`);
        continue;
      }
      seen.add(key);
      accepted.push({
        key,
        file,
        kind: detected.kind,
        mimeType: detected.mimeType,
        preview: URL.createObjectURL(file),
        progress: 0,
        status: "queued",
        message: "",
        warning: "",
        uploadId: "",
      });
      if (detected.kind === "video") {
        void readVideoDuration(file).then((duration) => {
          if (duration !== null && duration < 30) {
            updateItem(key, { warning: "This video is under 30 seconds. You can still upload it." });
          }
        });
      }
    }
    setMessages(nextMessages);
    if (accepted.length === 0) return;
    setQueue((current) => [...current, ...accepted]);
    pendingRef.current.push(...accepted);
    pumpQueue();
  }

  function pumpQueue() {
    while (activeRef.current < 2 && pendingRef.current.length > 0) {
      const item = pendingRef.current.shift();
      if (!item || cancelledRef.current.has(item.key)) continue;
      activeRef.current += 1;
      void uploadItem(item).finally(() => {
        activeRef.current = Math.max(0, activeRef.current - 1);
        pumpQueue();
      });
    }
  }

  async function uploadItem(item: QueueItem) {
    if (cancelledRef.current.has(item.key)) return;
    const controller = new AbortController();
    abortRef.current[item.key] = controller;
    updateItem(item.key, { status: "uploading", progress: 0, message: "" });
    try {
      const started = await withBackoff(
        () =>
          xhrPost(
            "/api/hub/upload/init",
            JSON.stringify({
              filename: item.file.name,
              mimeType: item.mimeType,
              byteSize: item.file.size,
              kind: item.kind,
              title: item.kind === "video" ? "Product video" : "Product-in-use stills",
            }),
            { "content-type": "application/json" },
            () => undefined,
            controller.signal,
          ),
        controller.signal,
      );
      if (!started.ok || !started.json.id) throw new Error(started.json.error || "Upload could not start.");
      const uploadId = started.json.id;
      updateItem(item.key, { uploadId });
      const chunkSize = Number(started.json.chunkSize) || 8 * 1024 * 1024;
      const total = Math.max(1, Math.ceil(item.file.size / chunkSize));
      for (let index = 0; index < total; index += 1) {
        const start = index * chunkSize;
        const chunk = item.file.slice(start, Math.min(item.file.size, start + chunkSize));
        const sent = await withBackoff(
          () =>
            xhrPost(
              "/api/hub/upload/chunk",
              chunk,
              {
                "content-type": "application/octet-stream",
                "x-upload-id": uploadId,
                "x-chunk-index": String(index),
              },
              (loaded) => {
                const done = start + loaded;
                updateItem(item.key, { progress: Math.min(99, Math.round((done / item.file.size) * 100)) });
              },
              controller.signal,
            ),
          controller.signal,
        );
        if (!sent.ok) throw new Error(sent.json.error || "A piece of this file did not upload.");
      }
      const complete = await withBackoff(
        () =>
          xhrPost(
            "/api/hub/upload/complete",
            JSON.stringify({ id: uploadId }),
            { "content-type": "application/json" },
            () => undefined,
            controller.signal,
          ),
        controller.signal,
      );
      if (!complete.ok) throw new Error(complete.json.error || "The upload could not be finished.");
      updateItem(item.key, { status: "done", progress: 100, message: "Uploaded", uploadId });
      const warning = queueRef.current.find((entry) => entry.key === item.key)?.warning || item.warning;
      if (warning) setNotes((current) => ({ ...current, [uploadId]: warning }));
      try {
        await onUploaded();
      } catch {
        // The file is already saved. A refresh failure should not mark it failed.
      }
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.message === "cancelled")) {
        updateItem(item.key, { status: "cancelled", message: "Cancelled" });
        return;
      }
      updateItem(item.key, {
        status: "failed",
        message: error instanceof Error && error.message !== "network" ? error.message : "Upload failed. You can retry this file.",
      });
    }
  }

  function cancelItem(key: string) {
    cancelledRef.current.add(key);
    pendingRef.current = pendingRef.current.filter((item) => item.key !== key);
    abortRef.current[key]?.abort();
    updateItem(key, { status: "cancelled", message: "Cancelled" });
  }

  function retryItem(key: string) {
    const item = queueRef.current.find((entry) => entry.key === key);
    if (!item) return;
    cancelledRef.current.delete(key);
    updateItem(key, { status: "queued", message: "", progress: 0 });
    pendingRef.current.push({ ...item, status: "queued", message: "", progress: 0 });
    pumpQueue();
  }

  const due = deliveredAt ? new Date(new Date(deliveredAt).getTime() + 45 * 24 * 60 * 60 * 1000) : null;
  const windowCopy = due
    ? `Due ${due.toLocaleDateString()}.`
    : "The 45-day window starts when your kit is delivered.";

  return (
    <section className="content-submit" id="content" aria-labelledby="contentTitle">
      <div className="wrap">
        <p className="eyebrow">Content</p>
        <h2 id="contentTitle">Submit your content</h2>
        {showStage1 ? (
          <p className="content-progress">Photos {Math.min(photos, 5)} of 5 · Video {Math.min(videos, 1)} of 1</p>
        ) : null}
        {showStage2 ? (
          <p className="content-progress">Photos {Math.min(photos, 5)} of 5 · Video {Math.min(videos, 1)} of 1 · 1 tagged social post</p>
        ) : null}
        {stage !== "paid" ? <p className="content-window">{windowCopy}</p> : null}
        <p className="content-clean">Clean files only, with no text or music overlays.</p>

        <div
          className={`dropzone${dragOver ? " is-over" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            if (event.dataTransfer.files.length) void addFiles(event.dataTransfer.files);
          }}
        >
          <input
            ref={inputRef}
            id="content-files"
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            onChange={(event) => {
              if (event.target.files?.length) void addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <button type="button" className="btn" onClick={() => inputRef.current?.click()}>
            Add photos or video
          </button>
          <p>{touchPicker ? "You can choose several photos and videos at once." : "Drop files here, or use the button. Photos and videos can be added together."}</p>
        </div>
        {uploading ? <p className="content-hint">Keep this page open while files upload.</p> : null}
        {messages.length > 0 ? (
          <ul className="file-errors">
            {messages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        ) : null}

        {queue.length > 0 ? (
          <ul className="upload-queue">
            {queue.map((item) => (
              <li key={item.key}>
                <span className="queue-thumb">{item.kind === "video" ? <span>Video</span> : <img src={item.preview} alt="" />}</span>
                <span className="queue-copy">
                  <span className="queue-name">{item.file.name}</span>
                  <span className="progress-track" aria-hidden="true"><span style={{ width: `${item.progress}%` }} /></span>
                  <span className="queue-meta">{item.status === "uploading" ? `${item.progress}%` : item.message || "Waiting"}</span>
                  {item.warning ? <span className="queue-warn">{item.warning}</span> : null}
                </span>
                {item.status === "failed" || item.status === "cancelled" ? (
                  <button type="button" className="copy-inline" onClick={() => retryItem(item.key)}>Retry</button>
                ) : null}
                {item.status === "uploading" || item.status === "queued" ? (
                  <button type="button" className="copy-inline" onClick={() => cancelItem(item.key)}>Cancel</button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="upload-grid">
          {uploads.length === 0 ? <p className="content-window">No content submitted yet.</p> : null}
          {uploads.map((item) => (
            <button type="button" className="upload-tile" key={item.id} onClick={() => setPreview(item)}>
              {item.mime_type.startsWith("video/") ? (
                <span className="upload-video">Video</span>
              ) : (
                <img src={`/api/files/${item.id}`} alt="" loading="lazy" />
              )}
              <span className="upload-status">{item.scaled_paid_ad ? "Scaled Paid Ad · US$200 Bonus Earned" : statusLabel(item.status)}</span>
              {notes[item.id] ? <span className="upload-note">{notes[item.id]}</span> : null}
              {item.review_note ? <span className="upload-note">{item.review_note}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {preview ? (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Content preview" onClick={() => setPreview(null)}>
          <div className="lightbox-body" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="lightbox-close" onClick={() => setPreview(null)}>Close</button>
            {preview.mime_type.startsWith("video/") ? (
              <video src={`/api/files/${preview.id}`} controls playsInline />
            ) : (
              <img src={`/api/files/${preview.id}`} alt={preview.title} />
            )}
            <p>{statusLabel(preview.status)}</p>
            {preview.review_note ? <p>{preview.review_note}</p> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
