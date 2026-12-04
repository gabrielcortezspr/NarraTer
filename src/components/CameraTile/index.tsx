import { memo, useEffect, useRef, useState } from "react";
import { NodeResizer, useStore } from "@xyflow/react";
import { Camera, EyeOff, Eye, X } from "lucide-react";
import NodeHandles from "@/components/ui/NodeHandles";
import { NIB_AT, PLATE_H } from "@/lib/quill";
import { entering } from "@/lib/entrance";
import { useCanvasStore, type CameraNodeData } from "@/stores/canvas";
import { cameraError, lastLook, listCameras, onLook, openCamera, releaseCamera } from "@/lib/cameraBus";
import { WORDS } from "@/lib/narrative";
import type { Node, NodeProps } from "@xyflow/react";

type CameraNode = Node<CameraNodeData, "camera">;

// The computer's camera as a page on the desk (D43). The live picture shows
// while the page is on screen; a character wired to it looks through it with
// `narrater camera look` (canvasBridge → cameraBus), which saves one frame as
// a PNG. The narrator can cover the camera: then nobody looks.

const LOD_ZOOM = 0.35;

function ago(ts: number): string {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

function CameraTile({ id, data, selected }: NodeProps<CameraNode>) {
  const [enter] = useState(() => entering(id));
  const lod = useStore((s) => s.transform[2] < LOD_ZOOM);
  const updateNodeData = useCanvasStore((s) => s.updateNodeData);
  const removeNode = useCanvasStore((s) => s.removeNode);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const covered = data.covered === true;
  const [, tick] = useState(0);

  // The live picture, while the page is on screen and uncovered
  useEffect(() => {
    if (covered || lod) return;
    let live = true;
    openCamera(id, data.deviceId)
      .then((stream) => {
        if (!live || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
        setError(null);
        listCameras().then((d) => live && setDevices(d)).catch(() => {});
      })
      .catch((e) => live && setError(cameraError(e)));
    return () => {
      live = false;
      if (videoRef.current) videoRef.current.srcObject = null;
      releaseCamera(id);
    };
  }, [id, data.deviceId, covered, lod]);

  // "Vera looked 12s ago": re-read when someone looks, and every few seconds
  useEffect(() => {
    const off = onLook(() => tick((n) => n + 1));
    const t = window.setInterval(() => tick((n) => n + 1), 5000);
    return () => { off(); window.clearInterval(t); };
  }, []);
  const look = lastLook(id);

  return (
    <div className={`group relative flex flex-col w-full h-full ${enter ? "narrater-enter" : ""}`}>
      <NodeResizer
        minWidth={240}
        minHeight={200}
        isVisible={selected}
        keepAspectRatio={false}
        lineStyle={{ borderColor: "transparent" }}
        handleStyle={{ width: 8, height: 8, borderRadius: 2, border: "1.5px solid var(--accent)", background: "var(--surface)" }}
      />

      {/* The name plate: the pen rests on the camera (lines leave from there) */}
      <div
        className="relative flex items-center gap-2 shrink-0 cursor-grab active:cursor-grabbing select-none pr-1"
        style={{ height: PLATE_H, paddingLeft: NIB_AT.x + 10 }}
      >
        <span className="absolute -translate-x-1/2 -translate-y-1/2 flex text-ink-2" style={{ left: NIB_AT.x, top: NIB_AT.y }}>
          <Camera size={13} />
        </span>
        <span className={`font-serif text-[17px] font-semibold truncate leading-none ${selected ? "text-accent-text" : "text-ink"} ${enter ? "narrater-enter-name" : ""}`}>
          {data.label}
        </span>
        <span className={`font-serif italic text-[13px] ${covered ? "text-ink-muted" : error ? "text-danger-text" : "text-accent-text"}`}>
          {covered ? WORDS.covered : error ? "can't see" : WORDS.watching}
        </span>
        <span className="flex-1" />
        <div className="nodrag flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          {devices.length > 1 && (
            <select
              value={data.deviceId ?? ""}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) => updateNodeData(id, { deviceId: e.target.value || undefined })}
              title="Which camera"
              className="max-w-[140px] h-6 bg-surface-2 border border-line rounded-md text-[12px] text-ink-2 outline-none"
            >
              <option value="">Default camera</option>
              {devices.map((d, i) => (
                <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>
              ))}
            </select>
          )}
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => updateNodeData(id, { covered: !covered })}
            title={covered ? "Uncover the camera" : "Cover the camera: nobody sees through it, not even the cast"}
            aria-label={covered ? "Uncover the camera" : "Cover the camera"}
            className="p-1 rounded text-ink-muted hover:text-ink transition-colors"
          >
            {covered ? <Eye size={13} /> : <EyeOff size={13} />}
          </button>
          <button
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => removeNode(id)}
            title="Take the camera off the desk"
            aria-label="Take the camera off the desk"
            className="p-1 rounded text-ink-muted hover:text-danger-text transition-colors"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* The picture */}
      <div
        className="relative flex-1 min-h-0 rounded-xl overflow-hidden bg-term border border-line"
        style={{ boxShadow: selected ? "var(--ring-accent), var(--shadow-tile)" : "var(--shadow-tile)" }}
      >
        <video ref={videoRef} muted playsInline className={`w-full h-full object-cover ${covered || error || lod ? "invisible" : ""}`} />
        {(covered || error) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
            <EyeOff size={22} className="text-ink-muted" />
            <span className="font-serif italic text-[14px] text-ink-2">
              {covered ? "The camera is covered. Nobody sees through it." : error}
            </span>
          </div>
        )}
        {look && !covered && (
          <span className="absolute left-2 bottom-2 rounded-md px-2 py-0.5 font-serif italic text-[12.5px] bg-scrim text-on-accent">
            {look.by} looked {ago(look.at)}
          </span>
        )}
      </div>
      <NodeHandles />
    </div>
  );
}

export default memo(CameraTile);
