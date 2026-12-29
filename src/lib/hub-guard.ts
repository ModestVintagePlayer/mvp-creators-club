let previewActive = false;

const HUB_WRITE_PATHS = [
  "/api/hub/sign",
  "/api/hub/order",
  "/api/hub/payout-method",
  "/api/hub/magic",
  "/api/hub/logout",
  "/api/hub/upload",
];

export function setCreatorPreviewActive(active: boolean) {
  previewActive = active;
}

export function creatorPreviewActive(): boolean {
  return previewActive;
}

function requestPath(input: string): string {
  try {
    return new URL(input, "http://preview.local").pathname;
  } catch {
    return input.split("?")[0] || input;
  }
}

export function isHubMutation(input: string, method = "GET"): boolean {
  const path = requestPath(input);
  if (path === "/api/hub/upload" || path.startsWith("/api/hub/upload/")) return true;
  if (method.toUpperCase() === "GET" || method.toUpperCase() === "HEAD") return false;
  return HUB_WRITE_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

function simulatedJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export async function hubFetch(input: string, init?: RequestInit): Promise<Response> {
  const method = init?.method || "GET";
  if (previewActive && isHubMutation(input, method)) {
    const path = requestPath(input);
    if (path.startsWith("/api/hub/upload")) {
      return simulatedJson({ error: "Preview uploads stay on this device." }, 409);
    }
    if (path === "/api/hub/logout") return simulatedJson({ ok: true });
    if (path === "/api/hub/magic") return simulatedJson({ message: "Preview mode does not send sign-in emails." });
    return simulatedJson({ ok: true, message: "Preview only. Nothing was saved." });
  }
  return fetch(input, init);
}

export function previewUploadId(): string {
  return `preview_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
