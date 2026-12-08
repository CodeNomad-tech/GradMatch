export function scoreCss(score) {
  const s = Number(score);
  if (Number.isNaN(s)) return "secondary";
  if (s >= 75) return "success";
  if (s >= 50) return "primary";
  if (s >= 30) return "warning";
  return "secondary";
}

export const STATUS_CSS = {
  submitted: "secondary",
  reviewing: "info",
  shortlisted: "primary",
  interview: "primary",
  offered: "success",
  hired: "success",
  rejected: "danger",
  withdrawn: "light",
  open: "success",
  draft: "secondary",
  closed: "dark",
  removed: "danger",
};

export function statusCss(status) {
  return STATUS_CSS[status] || "secondary";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateShort(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]}`;
}

export function formatDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${formatDate(iso)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function formatDateTimeSec(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${formatDateTime(iso)}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export function formatMonthYear(iso) {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatTodayFull() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}`;
}

export function timeSince(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export function safeNextUrl(next, fallback = "/dashboard/") {
  if (!next || typeof next !== "string") return fallback;
  if (next.startsWith("/") && !next.startsWith("//")) return next;
  return fallback;
}

export function truncate(str, max) {
  if (!str) return "";
  return str.length > max ? str.slice(0, max - 1) + "…" : str;
}
