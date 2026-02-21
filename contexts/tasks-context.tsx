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

const TASKS_STORAGE_KEY = "kloud_current_user_tasks";

function loadTasksFromStorage(): Task[] {
  if (typeof window === "undefined") return [];
  try {
    const s = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!s) return [];
    const parsed = JSON.parse(s) as Task[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTasksToStorage(tasks: Task[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
  } catch {}
}

const MOCK_TASKS: Task[] = [
  {
    id: "task-1",
    title: "Design new landing page header",
    completed: false,
    deadline: new Date(Date.now() + 2 * 86400000).toISOString().split("T")[0],
    assigned_to: "mock-user-1",
    assigned_to_name: "You",
    assigned_to_avatar: null,
    created_at: new Date().toISOString(),
  },
  {
    id: "task-2",
    title: "Set up CI/CD pipeline",
    completed: false,
    deadline: new Date(Date.now() + 1 * 86400000).toISOString().split("T")[0],
    assigned_to: "mock-user-2",
    assigned_to_name: "Alex Johnson",
    assigned_to_avatar: null,
    created_at: new Date().toISOString(),
  },
  {
    id: "task-3",
    title: "Write API documentation",
    completed: false,
    deadline: null,
    assigned_to: null,
    assigned_to_name: null,
    assigned_to_avatar: null,
    created_at: new Date().toISOString(),
  },
  {
    id: "task-4",
    title: "Fix mobile navigation bug",
    completed: true,
    deadline: new Date(Date.now() - 86400000).toISOString().split("T")[0],
    assigned_to: "mock-user-1",
    assigned_to_name: "You",
    assigned_to_avatar: null,
    created_at: new Date().toISOString(),
  },
  {
    id: "task-5",
    title: "Review brand color palette",
    completed: false,
    deadline: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
    assigned_to: null,
    assigned_to_name: null,
    assigned_to_avatar: null,
    created_at: new Date().toISOString(),
  },
];

let nextId = 6;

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
  ) => void;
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
  const currentUserId = currentUserIdProp ?? "mock-user-1";

  const [tasks, setTasks] = useState<Task[]>(() => {
    const stored = loadTasksFromStorage();
    if (stored.length > 0) {
      nextId = getNextId(stored);
      return stored;
    }
    return MOCK_TASKS;
  });

  useEffect(() => {
    saveTasksToStorage(tasks);
  }, [tasks]);

  // Sync from localStorage when another tab updates the list (e.g. created task in Chat tab)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === TASKS_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as Task[];
          if (Array.isArray(parsed)) {
            setTasks(parsed);
            nextId = getNextId(parsed);
          }
        } catch {}
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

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
