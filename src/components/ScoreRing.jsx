import { useEffect, useRef } from "react";

export default function ScoreRing({ score, css = "primary", big = false, darkText = false }) {
  const ref = useRef(null);
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));

  useEffect(() => {
    if (ref.current) {
      ref.current.style.setProperty("--pct", String(clamped));
    }
  }, [clamped]);

  return (
    <div
      ref={ref}
      className={`score-ring${big ? " lg" : ""} ring-${css}`}
      title={`${clamped}% match`}
    >
      <span className={darkText ? "text-dark" : undefined}>{clamped}%</span>
    </div>
  );
}
