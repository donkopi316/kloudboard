"use client";

import { useState, KeyboardEvent } from "react";
import Link from "next/link";
import { Task } from "@/lib/types/task.types";
import { cn } from "@/lib/utils";
import { Check, Plus, ArrowRight, ListTodo } from "lucide-react";

interface MyTasksWidgetProps {
  tasks: Task[];
  onAdd: (title: string) => void;
  onToggle: (taskId: string) => void;
}

export function MyTasksWidget({ tasks, onAdd, onToggle }: MyTasksWidgetProps) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");

  const activeTasks = tasks.filter((t) => !t.completed);
  const display = activeTasks.slice(0, 5);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && value.trim()) {
      onAdd(value.trim());
      setValue("");
    }
    if (e.key === "Escape") {
      setValue("");
      setAdding(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden h-full flex flex-col">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <ListTodo className="h-4 w-4 text-gray-500" />
          <h3 className="text-sm font-semibold text-gray-900">My Tasks</h3>
        </div>
        <Link
          href="/dashboard/tasks"
          className="text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1 transition-colors"
        >
          View all
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0 px-3 py-2">
        {display.length === 0 && !adding ? (
          <div className="flex flex-col items-center justify-center h-full py-8 px-4">
            <p className="text-sm text-gray-400">No tasks yet</p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {display.map((task) => (
              <div
                key={task.id}
                className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors group"
              >
                <button
                  onClick={() => onToggle(task.id)}
                  className="shrink-0 h-4 w-4 rounded-full border-2 border-gray-300 hover:border-gray-400 flex items-center justify-center transition-colors"
                >
                  <Check className="h-2.5 w-2.5 text-transparent group-hover:text-gray-300" />
                </button>
                <span className="flex-1 text-sm text-gray-800 truncate">{task.title}</span>
              </div>
            ))}
          </div>
        )}

        {activeTasks.length > 5 && (
          <Link
            href="/dashboard/tasks"
            className="block text-center text-xs text-gray-400 hover:text-gray-600 py-2 transition-colors"
          >
            +{activeTasks.length - 5} more
          </Link>
        )}
      </div>

      <div className="px-4 py-3 border-t border-gray-100 shrink-0">
        {adding ? (
          <input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => { if (!value.trim()) setAdding(false); }}
            placeholder="Task name, then Enter"
            className="w-full text-sm bg-transparent outline-none placeholder:text-gray-400"
          />
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-700 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Add task
          </button>
        )}
      </div>
    </div>
  );
}
