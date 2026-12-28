import { useEffect, useRef } from "react";

/**
 * Vidéo avec les contrôles natifs. Reprend à `startAt` (secondes) et signale
 * la position (onPosition) pendant la lecture, à la pause et à la fin.
 */
export default function VideoReader({ url, startAt = null, jump = null, onPosition }) {
  const videoRef = useRef(null);

  // « Revenir au début »
  useEffect(() => {
    if (jump && videoRef.current) videoRef.current.currentTime = jump.time ?? 0;
  }, [jump]);

  const report = () => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    onPosition?.(v.currentTime, v.duration);
  };

  const handleLoaded = () => {
    const v = videoRef.current;
    if (v && startAt != null && Number.isFinite(v.duration) && startAt < v.duration) {
      v.currentTime = startAt;
    }
    report();
  };

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center bg-neutral-950 p-0 sm:p-4">
      <div className="w-full max-w-5xl overflow-hidden bg-black shadow-2xl sm:rounded-2xl">
        <video
          ref={videoRef}
          src={url}
          data-testid="video-reader"
          className="aspect-video max-h-[calc(100dvh-9rem)] w-full"
          controls
          autoPlay
          onLoadedMetadata={handleLoaded}
          onTimeUpdate={report}
          onPause={report}
          onEnded={report}
        />
      </div>
    </div>
  );
}
