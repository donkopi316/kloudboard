"use client";

import {
  createContext,
  useContext,
  useCallback,
  useState,
  useMemo,
  useEffect,
  type ReactNode,
} from "react";
import { Task } from "@/lib/types/task.types";

const TASKS_STORAGE_PREFIX = "kloud_tasks_";

function getStorageKey(userId: string): string {
  return `${TASKS_STORAGE_PREFIX}${userId}`;
}

function loadTasksFromStorage(userId: string): Task[] {
  if (typeof window === "undefined" || !userId) return [];
  try {
    const s = localStorage.getItem(getStorageKey(userId));
    if (!s) return [];
    const parsed = JSON.parse(s) as Task[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTasksToStorage(userId: string, tasks: Task[]) {
  if (typeof window === "undefined" || !userId) return;
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(tasks));
  } catch { }
}

let nextId = 1;

function getNextId(tasks: Task[]): number {
  let max = 5;
  for (const t of tasks) {
    const m = /^task-(\d+)$/.exec(t.id);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return max + 1;
}

interface TasksContextValue {
  currentUserId: string;
  getTasks: () => Task[];
  addTask: (
    title: string,
    deadline?: string,
    assignedTo?: { id: string; name: string; avatar?: string | null }
  ) => string;
  toggleTask: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  editTask: (
    taskId: string,
    updates: {
      title?: string;
      deadline?: string | null;
      assigned_to?: string | null;
      assigned_to_name?: string | null;
      assigned_to_avatar?: string | null;
    }
  ) => void;
}

const TasksContext = createContext<TasksContextValue | null>(null);

export function TasksProvider({
  children,
  currentUserId: currentUserIdProp,
}: {
  children: ReactNode;
  currentUserId?: string;
}) {
  const currentUserId = currentUserIdProp ?? "";

  const [tasks, setTasks] = useState<Task[]>([]);

  // One-time cleanup of old shared localStorage key
  useEffect(() => {
    if (typeof window === "undefined") return;
    try { localStorage.removeItem("kloud_current_user_tasks"); } catch { }
  }, []);

  // Load tasks when userId is available
  useEffect(() => {
    if (!currentUserId) {
      setTasks([]);
      return;
    }
    const stored = loadTasksFromStorage(currentUserId);
    nextId = getNextId(stored);
    setTasks(stored);
  }, [currentUserId]);

  useEffect(() => {
    if (currentUserId) {
      saveTasksToStorage(currentUserId, tasks);
    }
  }, [tasks, currentUserId]);

  // Sync from localStorage when another tab updates the list
  useEffect(() => {
    if (typeof window === "undefined" || !currentUserId) return;
    const key = getStorageKey(currentUserId);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Task[];
          if (Array.isArray(parsed)) {
            setTasks(parsed);
            nextId = getNextId(parsed);
          }
        } catch { }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [currentUserId]);

  const getTasks = useCallback((): Task[] => tasks, [tasks]);

  const addTask = useCallback(
    (
      title: string,
      deadline?: string,
      assignedTo?: { id: string; name: string; avatar?: string | null }
    ) => {
      const task: Task = {
        id: `task-${nextId++}`,
        title,
        completed: false,
        deadline: deadline || null,
        assigned_to: assignedTo?.id || null,
        assigned_to_name: assignedTo?.name || null,
        assigned_to_avatar: assignedTo?.avatar || null,
        created_at: new Date().toISOString(),
      };
      setTasks((prev) => [...prev, task]);
      return task.id;
    },
    []
  );

  const toggleTask = useCallback((taskId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, completed: !t.completed } : t
      )
    );
  }, []);

  const deleteTask = useCallback((taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  }, []);

  const editTask = useCallback(
    (
      taskId: string,
      updates: {
        title?: string;
        deadline?: string | null;
        assigned_to?: string | null;
        assigned_to_name?: string | null;
        assigned_to_avatar?: string | null;
      }
    ) => {
      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, ...updates } : t))
      );
    },
    []
  );

  const value = useMemo(
    () => ({
      currentUserId,
      getTasks,
      addTask,
      toggleTask,
      deleteTask,
      editTask,
    }),
    [currentUserId, getTasks, addTask, toggleTask, deleteTask, editTask]
  );

  return (
    <TasksContext.Provider value={value}>{children}</TasksContext.Provider>
  );
}

export function useTasksContext() {
  return useContext(TasksContext);
}
