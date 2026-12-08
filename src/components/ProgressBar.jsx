import { useEffect, useRef } from "react";

export default function ProgressBar({ pct, className = "" }) {
  const ref = useRef(null);
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));

  useEffect(() => {
    if (ref.current) {
      ref.current.style.width = `${clamped}%`;
    }
  }, [clamped]);

  return (
    <div
      className={`progress ${className}`.trim()}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <div ref={ref} className="progress-bar" />
    </div>
  );
}
