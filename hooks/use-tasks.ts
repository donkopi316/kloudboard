import { useState, useCallback, useEffect } from "react";
import { Task } from "@/lib/types/task.types";
import { useTasksContext } from "@/contexts/tasks-context";

let _nextId = 1;

export function useTasks(_userId: string) {
  const ctx = useTasksContext();
  const [localTasks, setLocalTasks] = useState<Task[]>([]);

  useEffect(() => {
    if (!ctx) setLocalTasks([]);
  }, [ctx]);

  const tasks = ctx ? ctx.getTasks() : localTasks;
  const activeTasks = tasks.filter((t) => !t.completed);
  const completedTasks = tasks.filter((t) => t.completed);

  const addTask = useCallback(
    (title: string, deadline?: string, assignedTo?: { id: string; name: string; avatar?: string | null }): string => {
      if (ctx) {
        return ctx.addTask(title, deadline, assignedTo);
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
        return task.id;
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
