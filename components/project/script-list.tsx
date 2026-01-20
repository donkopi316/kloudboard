"use client";

import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FileText, Clock } from "lucide-react";
import { Database } from "@/lib/types/database.types";

type Script = Database["public"]["Tables"]["scripts"]["Row"];

interface ScriptListProps {
  scripts: Script[];
  projectId: string;
}

const statusColors = {
  draft: "bg-secondary",
  in_progress: "bg-primary",
  completed: "bg-primary",
};

const statusLabels = {
  draft: "Draft",
  in_progress: "In Progress",
  completed: "Completed",
};

export function ScriptList({ scripts, projectId }: ScriptListProps) {
  if (scripts.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <FileText className="h-16 w-16 text-muted-foreground mb-4" />
          <h3 className="text-xl font-semibold mb-2">No scripts yet</h3>
          <p className="text-muted-foreground text-center">
            Create your first script to start writing with AI assistance
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {scripts.map((script) => (
        <Card key={script.id} className="hover:shadow-md transition-shadow">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <CardTitle className="flex items-center gap-2">
                  {script.title}
                  <Badge className={statusColors[script.status]}>
                    {statusLabels[script.status]}
                  </Badge>
                </CardTitle>
                <CardDescription className="flex items-center gap-2 mt-2">
                  <Clock className="h-3 w-3" />
                  Updated {new Date(script.updated_at).toLocaleDateString()}
                </CardDescription>
              </div>
              <Link href={`/project/${projectId}/script/${script.id}`}>
                <Button>Open</Button>
              </Link>
            </div>
          </CardHeader>
          {script.content && (
            <CardContent>
              <p className="text-sm text-muted-foreground line-clamp-2">
                {script.content}
              </p>
            </CardContent>
          )}
        </Card>
      ))}
    </div>
  );
}
