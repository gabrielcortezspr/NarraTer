// The computer's camera on the desk (D43). One stream per camera page, shared
// by its tile (the live picture) and by `narrater camera look` (a frame for a
// character). A stream opens when someone needs it and closes when nobody
// does: a camera page that scrolled off screen doesn't keep the light on.

interface Open {
  stream: Promise<MediaStream>;
  users: number;
}

const streams = new Map<string, Open>();

function constraints(deviceId?: string): MediaStreamConstraints {
  return {
    video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1280 } } : { width: { ideal: 1280 } },
    audio: false,
  };
}

/** Why the camera can't open, in the narrator's words. */
export function cameraError(e: unknown): string {
  const name = (e as { name?: string })?.name ?? "";
  if (!navigator.mediaDevices?.getUserMedia) return "This window can't reach a camera.";
  if (name === "NotAllowedError" || name === "SecurityError") return "The camera wasn't allowed.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera found.";
  if (name === "NotReadableError") return "Another program is using the camera.";
  return `The camera didn't open (${name || String(e)}).`;
}

/** Starts (or shares) the stream of camera page `id`. Pair with `releaseCamera`. */
export function openCamera(id: string, deviceId?: string): Promise<MediaStream> {
  const open = streams.get(id);
  if (open) {
    open.users++;
    return open.stream;
  }
  if (!navigator.mediaDevices?.getUserMedia) return Promise.reject(new Error("no mediaDevices"));
  const stream = navigator.mediaDevices.getUserMedia(constraints(deviceId));
  streams.set(id, { stream, users: 1 });
  stream.catch(() => streams.delete(id));
  return stream;
}

export function releaseCamera(id: string) {
  const open = streams.get(id);
  if (!open) return;
  open.users--;
  if (open.users > 0) return;
  streams.delete(id);
  open.stream.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {});
}

/** The video devices the system offers (labels show once a camera was allowed). */
export async function listCameras(): Promise<MediaDeviceInfo[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
}

/** One frame of camera page `id`, as PNG base64 (no data: prefix). */
export async function lookThrough(id: string, deviceId?: string, maxWidth = 1280): Promise<string> {
  const stream = await openCamera(id, deviceId);
  try {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();
    // The first frames of a camera that just woke are often dark: wait a beat
    await new Promise((r) => setTimeout(r, 350));
    const scale = Math.min(1, maxWidth / (video.videoWidth || maxWidth));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round((video.videoWidth || 640) * scale);
    canvas.height = Math.round((video.videoHeight || 480) * scale);
    canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
    video.srcObject = null;
    return canvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
  } finally {
    releaseCamera(id);
  }
}

/** When a camera page last looked for a character: the tile says so. */
const looks = new Map<string, { by: string; at: number }>();
const lookListeners = new Set<() => void>();
export function noteLook(id: string, by: string) {
  looks.set(id, { by, at: Date.now() });
  lookListeners.forEach((f) => f());
}
export function lastLook(id: string) {
  return looks.get(id);
}
export function onLook(f: () => void): () => void {
  lookListeners.add(f);
  return () => lookListeners.delete(f);
}
