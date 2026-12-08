import { useEffect, useRef } from "react";
import Chart from "chart.js/auto";

const PALETTE = [
  "#0d6b3a",
  "#d9731e",
  "#c8102e",
  "#1c2321",
  "#4f9d72",
  "#f0a868",
  "#8aa39a",
  "#b5482f",
  "#2e8b57",
  "#6b7a74",
];

export default function ChartCanvas({ type = "doughnut", data, label = "", color = "#0d6b3a", axis = "x", ariaLabel }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current || !data || !data.labels || !data.values) return;
    const isRound = type === "doughnut" || type === "pie";
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.color = "#5d6b65";

    const chart = new Chart(canvasRef.current, {
      type,
      data: {
        labels: data.labels,
        datasets: [
          {
            label,
            data: data.values,
            backgroundColor: isRound ? PALETTE : color,
            borderColor: type === "line" ? "#0d6b3a" : isRound ? "#fff" : undefined,
            borderRadius: type === "bar" ? 6 : 0,
            tension: 0.3,
            fill: type === "line" ? { target: "origin", above: "rgba(13,107,58,.08)" } : false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: axis,
        plugins: { legend: { display: isRound, position: "bottom" } },
        scales: isRound
          ? {}
          : {
              y: { beginAtZero: true, ticks: { precision: 0 } },
              x: { ticks: { precision: 0 } },
            },
      },
    });

    return () => {
      chart.destroy();
    };
  }, [type, data, label, color, axis]);

  return (
    <div className="chart-box">
      <canvas ref={canvasRef} aria-label={ariaLabel} />
    </div>
  );
}
