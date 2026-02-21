import { useState, useCallback, useEffect } from "react";
import { Task } from "@/lib/types/task.types";
import { useTasksContext } from "@/contexts/tasks-context";

const MOCK_TASKS: Task[] = [
  { id: "task-1", title: "Design new landing page header", completed: false, deadline: new Date(Date.now() + 2 * 86400000).toISOString().split("T")[0], assigned_to: "mock-user-1", assigned_to_name: "You", assigned_to_avatar: null, created_at: new Date().toISOString() },
  { id: "task-2", title: "Set up CI/CD pipeline", completed: false, deadline: new Date(Date.now() + 1 * 86400000).toISOString().split("T")[0], assigned_to: "mock-user-2", assigned_to_name: "Alex Johnson", assigned_to_avatar: null, created_at: new Date().toISOString() },
  { id: "task-3", title: "Write API documentation", completed: false, deadline: null, assigned_to: null, assigned_to_name: null, assigned_to_avatar: null, created_at: new Date().toISOString() },
  { id: "task-4", title: "Fix mobile navigation bug", completed: true, deadline: new Date(Date.now() - 86400000).toISOString().split("T")[0], assigned_to: "mock-user-1", assigned_to_name: "You", assigned_to_avatar: null, created_at: new Date().toISOString() },
  { id: "task-5", title: "Review brand color palette", completed: false, deadline: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0], assigned_to: null, assigned_to_name: null, assigned_to_avatar: null, created_at: new Date().toISOString() },
];

let _nextId = 6;

export function useTasks(_userId: string) {
  const ctx = useTasksContext();
  const [localTasks, setLocalTasks] = useState<Task[]>([]);

  useEffect(() => {
    if (!ctx) setLocalTasks(MOCK_TASKS);
  }, [ctx]);

  const tasks = ctx ? ctx.getTasks() : localTasks;
  const activeTasks = tasks.filter((t) => !t.completed);
  const completedTasks = tasks.filter((t) => t.completed);

  const addTask = useCallback(
    (title: string, deadline?: string, assignedTo?: { id: string; name: string; avatar?: string | null }) => {
      if (ctx) {
        ctx.addTask(title, deadline, assignedTo);
      } else {
        const task: Task = {
          id: `task-${_nextId++}`,
          title,
          completed: false,
          deadline: deadline || null,
          assigned_to: assignedTo?.id || null,
          assigned_to_name: assignedTo?.name || null,
          assigned_to_avatar: assignedTo?.avatar || null,
          created_at: new Date().toISOString(),
        };
        setLocalTasks((prev) => [...prev, task]);
      }
    },
    [ctx]
  );

  const toggleTask = useCallback(
    (taskId: string) => {
      if (ctx) ctx.toggleTask(taskId);
      else setLocalTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)));
    },
    [ctx]
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      if (ctx) ctx.deleteTask(taskId);
      else setLocalTasks((prev) => prev.filter((t) => t.id !== taskId));
    },
    [ctx]
  );

  const editTask = useCallback(
    (taskId: string, updates: { title?: string; deadline?: string | null; assigned_to?: string | null; assigned_to_name?: string | null; assigned_to_avatar?: string | null }) => {
      if (ctx) ctx.editTask(taskId, updates);
      else setLocalTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...updates } : t)));
    },
    [ctx]
  );

  return {
    tasks,
    activeTasks,
    completedTasks,
    addTask,
    toggleTask,
    deleteTask,
    editTask,
    currentUserId: ctx?.currentUserId ?? _userId,
  };
}
