export class BodyTooLargeError extends Error {
  constructor() {
    super("Request body is too large.");
    this.name = "BodyTooLargeError";
  }
}

export function contentLengthExceeds(request: Request, maxBytes: number): boolean {
  const raw = request.headers.get("content-length");
  if (raw == null || raw === "") return false;
  const length = Number(raw);
  return !Number.isFinite(length) || length < 0 || length > maxBytes;
}

export async function readBodyLimited(request: Request, maxBytes: number): Promise<Uint8Array> {
  if (contentLengthExceeds(request, maxBytes)) throw new BodyTooLargeError();
  const body = request.body;
  if (!body) return new Uint8Array();

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function formDataLimited(request: Request, maxBytes: number): Promise<FormData> {
  const bytes = await readBodyLimited(request, maxBytes);
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  const bounded = new Request(request.url, {
    method: "POST",
    headers,
    body: bytes,
  });
  return bounded.formData();
}
