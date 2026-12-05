export type ProgressSource = { ingestion_status: string; chars: number };
type Task = { id: string; sourceId: string | null };
export type ProgressPlan = {
  source_progress: Record<string, number>;
  ai_plan?: { days: { tasks: Task[] }[] } | null;
  completed_tasks?: string[];
};

export function extractionScore(source?: ProgressSource): number {
  if (!source) return 0;
  if (source.ingestion_status === "completed" && source.chars > 0) return 100;
  if (source.ingestion_status === "processing") return 50;
  if (source.ingestion_status === "queued") return 20;
  return 0;
}

export function sourcePercent(plan: ProgressPlan, id: string, source?: ProgressSource): number {
  const tasks = plan.ai_plan?.days.flatMap((day) => day.tasks).filter((task) => task.sourceId === id) ?? [];
  const done = new Set(plan.completed_tasks ?? []);
  const taskScore = tasks.length ? tasks.filter((task) => done.has(task.id)).length / tasks.length * 50 : 0;
  const automatic = extractionScore(source) / 2 + taskScore;
  return Math.round(Math.min(100, Math.max(0, plan.source_progress[id] ?? 0, automatic)));
}

export function planPercent(plan: ProgressPlan, sources?: Map<string, ProgressSource>): number {
  const ids = Object.keys(plan.source_progress);
  const parts = ids.map((id) => sourcePercent(plan, id, sources?.get(id)));
  const unlinked = plan.ai_plan?.days.flatMap((day) => day.tasks).filter((task) => !task.sourceId || !ids.includes(task.sourceId)) ?? [];
  if (unlinked.length) {
    const done = new Set(plan.completed_tasks ?? []);
    parts.push(unlinked.filter((task) => done.has(task.id)).length / unlinked.length * 100);
  }
  return parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 0;
}