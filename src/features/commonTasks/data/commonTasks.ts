import { CommonTask } from "../types/commonTask";

// Temporary in-memory store partitioned by ownerId. Notes are discarded when the app process ends.
const tasksByOwner = new Map<string, CommonTask[]>();
const seededOwners = new Set<string>();
let activeOwnerId = "guest";

function ensureSeeded(ownerId: string): void {
  const key = ownerId || "guest";
  if (seededOwners.has(key)) return;
  seededOwners.add(key);

  const now = new Date();
  const nowIso = now.toISOString();
  const earlierIso = new Date(now.getTime() - 2 * 86_400_000).toISOString();

  tasksByOwner.set(key, [
    { id: "seed-ct-1", title: "Back up laptop photos", completed: false, completedAt: null, position: 0, createdAt: nowIso, updatedAt: nowIso },
    { id: "seed-ct-2", title: "Clean desk drawer", completed: false, completedAt: null, position: 1, createdAt: nowIso, updatedAt: nowIso },
    { id: "seed-ct-3", title: "Plan weekend hike", completed: false, completedAt: null, position: 2, createdAt: nowIso, updatedAt: nowIso },
    { id: "seed-ct-4", title: "Renew library card", completed: false, completedAt: null, position: 3, createdAt: nowIso, updatedAt: nowIso },
    { id: "seed-ct-5", title: "Replace water filter", completed: true, completedAt: earlierIso, position: 4, createdAt: earlierIso, updatedAt: earlierIso },
    { id: "seed-ct-6", title: "Organize phone home screen", completed: true, completedAt: earlierIso, position: 5, createdAt: earlierIso, updatedAt: earlierIso },
    { id: "seed-ct-7", title: "Pay electricity bill", completed: true, completedAt: nowIso, position: 6, createdAt: earlierIso, updatedAt: nowIso },
  ]);
}

function readBucket(ownerId = activeOwnerId): CommonTask[] {
  ensureSeeded(ownerId);
  return tasksByOwner.get(ownerId) ?? [];
}

function writeBucket(next: CommonTask[], ownerId = activeOwnerId): void {
  tasksByOwner.set(ownerId, next);
}

export function setCommonTasksOwner(ownerId: string): void {
  activeOwnerId = ownerId || "guest";
}

export function getCommonTasksCompletedCount(ownerId = activeOwnerId): number {
  return readBucket(ownerId).filter((task) => task.completed).length;
}

export function getCommonTasksActivitySummary(ownerId = activeOwnerId) {
  const items = readBucket(ownerId);
  const completed = items.filter((t) => t.completed).length;
  const pending = items.length - completed;
  const sorted = items
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const recent = sorted
    .slice(0, 5)
    .map((t) => ({
      id: t.id,
      title: t.title,
      meta: t.completed ? "Completed" : "Pending",
    }));
  return {
    completed,
    pending,
    total: items.length,
    items: sorted.map((t) => ({
      id: t.id,
      title: t.title,
      completed: t.completed,
      updatedAt: t.updatedAt,
    })),
    recent,
  };
}

export function hasGuestCommonTasks(): boolean {
  return readBucket("guest").length > 0;
}

export function migrateGuestCommonTasksToOwner(targetOwnerId: string): number {
  if (!targetOwnerId || targetOwnerId === "guest") return 0;
  const guestItems = readBucket("guest");
  if (guestItems.length === 0) return 0;
  const existing = readBucket(targetOwnerId);
  const existingIds = new Set(existing.map((item) => item.id));
  const copied = guestItems
    .filter((item) => !existingIds.has(item.id))
    .map((item) => ({ ...item, id: `migrated-${item.id}` }));
  if (copied.length > 0) {
    writeBucket([...existing, ...copied], targetOwnerId);
  }
  return copied.length;
}

export async function listCommonTasks(): Promise<CommonTask[]> {
  return readBucket()
    .slice()
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.position - b.position)
    .map((task) => ({ ...task }));
}

export async function createCommonTask(title: string): Promise<CommonTask> {
  const now = new Date().toISOString();
  const tasks = readBucket();
  const position = tasks.reduce((max, task) => Math.max(max, task.position), -1) + 1;
  const created: CommonTask = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`, title, completed: false, completedAt: null, position, createdAt: now, updatedAt: now };
  writeBucket([...tasks, created]);
  return { ...created };
}

export async function updateCommonTask(id: string, title: string): Promise<void> {
  const now = new Date().toISOString();
  writeBucket(readBucket().map((task) => task.id === id ? { ...task, title, updatedAt: now } : task));
}

export async function toggleCommonTask(id: string): Promise<void> {
  const now = new Date().toISOString();
  writeBucket(readBucket().map((task) => task.id === id ? { ...task, completed: !task.completed, completedAt: !task.completed ? now : null, updatedAt: now } : task));
}

export async function deleteCommonTask(id: string): Promise<void> {
  writeBucket(readBucket().filter((task) => task.id !== id));
}

export async function reorderCommonTasks(ordered: CommonTask[]): Promise<void> {
  const positions = new Map(ordered.map((task, index) => [task.id, index]));
  writeBucket(
    readBucket().map((task) => {
      const position = positions.get(task.id);
      return position === undefined ? task : { ...task, position };
    }),
  );
}
