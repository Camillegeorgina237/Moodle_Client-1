// Correction en série : file des copies, copie suivante à corriger, brouillons de notes.

const subId = (row) => row?.submission?.id;

/** Copie suivante encore « À évaluer » après `currentId` (en repartant du début), ou null */
export function nextToGrade(queue, currentId) {
  const start = queue.findIndex((row) => subId(row) === currentId);
  for (let step = 1; step < queue.length; step++) {
    const row = queue[(start + step + queue.length) % queue.length];
    if (row.submission?.state === "SUBMITTED" && subId(row) !== currentId) return row;
  }
  return null;
}

/** Nombre de copies notées / total */
export function gradingProgress(queue) {
  const done = queue.filter((row) => row.submission?.state === "GRADED").length;
  return { done, total: queue.length, percent: queue.length ? Math.round((done / queue.length) * 100) : 0 };
}

/** Valeurs affichées pour une copie : le brouillon s'il existe, sinon ce qui est enregistré */
export function formValues(submission, draft) {
  return draft ?? {
    grade: submission?.grade != null ? String(submission.grade) : "",
    feedback: submission?.feedback || "",
  };
}

/** Le brouillon diffère-t-il de ce qui est enregistré ? */
export function isDirty(submission, draft) {
  if (!draft) return false;
  const saved = formValues(submission, null);
  return draft.grade.trim() !== saved.grade.trim() || draft.feedback.trim() !== saved.feedback.trim();
}

/** Commentaires déjà écrits pour ce devoir, à réutiliser (les plus courants d'abord) */
export function reusableComments(queue, limit = 6) {
  const counts = new Map();
  for (const row of queue) {
    const text = row.submission?.feedback?.trim();
    if (text) counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([text]) => text);
}

/** Vérifie une note saisie : { value } ou { error } */
export function parseGrade(input, maxGrade) {
  const value = parseFloat(String(input).replace(",", "."));
  if (Number.isNaN(value)) return { error: "Saisissez une note." };
  if (value < 0 || value > maxGrade) return { error: `La note doit être entre 0 et ${maxGrade}.` };
  return { value };
}
