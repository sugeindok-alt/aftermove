import { useEffect, useRef, useState } from "react";
import { Download, Film, ImageIcon, X } from "lucide-react";
import type { Moment } from "../share/replay";
// The renderer pulls in react-dom/server, so it loads only when sharing.
const loadReplay = () => import("../share/replay");
const W = 720,
  H = 986;

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Records the key moment as a video right away, then offers downloads. */
export function ShareReplay({
  moment,
  onClose,
}: {
  moment: Moment;
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [video, setVideo] = useState<{ blob: Blob; url: string }>(),
    [error, setError] = useState(""),
    [recording, setRecording] = useState(false);
  const name = `aftermove-${moment.move.classification.toLowerCase()}-${moment.move.san.replace(/[^a-z0-9]/gi, "")}`;
  useEffect(() => {
    const ctrl = new AbortController();
    const el = canvas.current;
    if (!el) return;
    setRecording(true);
    loadReplay()
      .then(({ canRecordVideo, recordVideo, renderImage }) => {
        if (!canRecordVideo()) {
          void renderImage(el, moment);
          throw new Error("no-video");
        }
        return recordVideo(el, moment, ctrl.signal);
      })
      .then((blob) => {
        if (ctrl.signal.aborted) return;
        setVideo({ blob, url: URL.createObjectURL(blob) });
      })
      .catch((e) =>
        setError(
          (e as Error).message === "no-video"
            ? "This browser can't record video. You can still save an image."
            : "Recording failed. You can still save an image.",
        ),
      )
      .finally(() => !ctrl.signal.aborted && setRecording(false));
    return () => ctrl.abort();
  }, []);
  useEffect(() => () => video && URL.revokeObjectURL(video.url), [video]);
  return (
    <div className="modal-backdrop">
      <div className="modal share-modal" role="dialog" aria-modal="true" aria-label="Share replay">
        <button className="modal-close icon-button" aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>
        <h2>Share this moment</h2>
        <div className="share-stage">
          <canvas
            ref={canvas}
            width={W}
            height={H}
            hidden={!!video}
            aria-label="Replay preview"
          />
          {video && (
            <video src={video.url} autoPlay loop muted playsInline controls />
          )}
        </div>
        <p className="share-status" role="status">
          {recording ? "Recording your clip…" : video ? "Your clip is ready." : error}
        </p>
        <div className="share-actions">
          <button
            className="primary"
            disabled={!video}
            onClick={() => video && save(video.blob, name + ".webm")}
          >
            <Film size={16} />
            Download video
          </button>
          <button
            className="secondary"
            disabled={recording}
            onClick={async () => {
              const c = document.createElement("canvas");
              c.width = W;
              c.height = H;
              const { renderImage } = await loadReplay();
              const blob = await renderImage(c, moment);
              if (blob) save(blob, name + ".png");
            }}
          >
            <ImageIcon size={16} />
            Save image
          </button>
        </div>
        <small className="share-note">
          <Download size={12} /> Saved to your device. Nothing is uploaded.
        </small>
      </div>
    </div>
  );
}
