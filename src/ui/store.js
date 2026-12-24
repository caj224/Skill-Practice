import { emptyState, readState } from "../engine/progress.js";

const KEY = "skill-practice:v1";

export function load() {
  try { return readState(JSON.parse(localStorage.getItem(KEY))) ?? emptyState(); }
  catch { return emptyState(); }
}

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch { return false; }
}

export function download(state) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: "application/json" }));
  a.download = `skill-practice-${new Date().toLocaleDateString("en-CA")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
