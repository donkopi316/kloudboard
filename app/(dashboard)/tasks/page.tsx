"use client";

import Link from "next/link";
import { ListTodo, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PageLayout,
  PageNavbar,
  PageContent,
} from "@/components/page-layout";
import { TaskList, TaskListMember } from "@/components/tasks/task-list";
import { useTasks } from "@/hooks/use-tasks";
import { useAuth } from "@/hooks/use-auth";
import { useProject } from "@/hooks/use-project";
import { getCurrentUserId } from "@/lib/utils";
import { useTeamMembers } from "@/hooks/use-team-members";

/** Embeddable task list without page chrome (used by Board page) */
export function TasksEmbed() {
  const { user } = useAuth();
  const { projectId, loading: projectLoading } = useProject();
  const { activeTasks, completedTasks, addTask, toggleTask, deleteTask, editTask, currentUserId } = useTasks(
    getCurrentUserId(user)
  );
  const { data: members = [] } = useTeamMembers(projectId);

  if (!projectId && !projectLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: "10vh" }}>
        <div className="text-center max-w-sm">
          <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
            <ListTodo className="h-7 w-7 text-gray-400" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900 mb-2">No project selected</h2>
          <p className="text-sm text-gray-500 mb-6">Create a project to start managing tasks.</p>
          <Button
            onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}
            className="bg-gray-900 text-white hover:bg-gray-800"
          >
            <FolderPlus className="h-4 w-4 mr-2" />
            Create project
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-6">
      <div className="max-w-xl mx-auto">
        <TaskList
          activeTasks={activeTasks}
          completedTasks={completedTasks}
          onAdd={addTask}
          onToggle={toggleTask}
          onDelete={deleteTask}
          onEdit={editTask}
          members={members as TaskListMember[]}
          currentUserId={currentUserId}
        />
      </div>
    </div>
  );
}

export default function TasksPage() {
  const { user } = useAuth();
  const { projectId, loading: projectLoading } = useProject();
  const { activeTasks, completedTasks, addTask, toggleTask, deleteTask, editTask, currentUserId } = useTasks(
    getCurrentUserId(user)
  );
  const { data: members = [] } = useTeamMembers(projectId);

  const breadcrumb = (
    <div className="flex items-center gap-1">
      <Link href="/dashboard" className="text-gray-400 hover:text-gray-600 transition-colors">
        Dashboard
      </Link>
      <span className="text-gray-300 mx-0.5">/</span>
      <span>Tasks</span>
    </div>
  );

  if (!projectId && !projectLoading) {
    return (
      <PageLayout>
        <PageNavbar title={breadcrumb} />
        <div className="flex-1 flex items-center justify-center p-8" style={{ paddingBottom: "10vh" }}>
          <div className="text-center max-w-sm">
            <div className="h-14 w-14 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-5">
              <ListTodo className="h-7 w-7 text-gray-400" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">No project selected</h2>
            <p className="text-sm text-gray-500 mb-6">Create a project to start managing tasks.</p>
            <Button
              onClick={() => window.dispatchEvent(new CustomEvent("createProject"))}
              className="bg-gray-900 text-white hover:bg-gray-800"
            >
              <FolderPlus className="h-4 w-4 mr-2" />
              Create project
            </Button>
          </div>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <PageNavbar title={breadcrumb} />
      <PageContent>
        <div className="max-w-xl mx-auto">
          <TaskList
            activeTasks={activeTasks}
            completedTasks={completedTasks}
            onAdd={addTask}
            onToggle={toggleTask}
            onDelete={deleteTask}
            onEdit={editTask}
            members={members as TaskListMember[]}
            currentUserId={currentUserId}
          />
        </div>
      </PageContent>
    </PageLayout>
  );
}
