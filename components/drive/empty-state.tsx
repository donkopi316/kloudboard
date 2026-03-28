"use client";

import { FolderTree, Upload, FolderPlus, Star, Users, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DriveSection } from "./drive-sidebar";

interface EmptyStateProps {
  onUpload?: () => void;
  onCreateFolder?: () => void;
  section?: DriveSection;
}

function EmptyStateContent({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center max-w-sm translate-x-[3px] -translate-y-[85px]">
      {children}
    </div>
  );
}

// QA: Invitees see folder shares under Shared (sidebar), not Starred or an empty My Drive root.
export function EmptyState({ onUpload, onCreateFolder, section = 'my-drive' }: EmptyStateProps) {
  if (section === 'starred') {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <EmptyStateContent>
          <Star className="h-10 w-10 text-muted-foreground mb-5" />
          <h3 className="mb-2 text-lg font-semibold text-foreground">
            No starred files
          </h3>
          <p className="mb-6 text-sm text-muted-foreground leading-relaxed">
            Star important files to access them quickly. Click the star icon on any file to add it here.
            Folders or files shared with you by teammates are listed under{" "}
            <span className="font-medium text-foreground">Shared</span> in the sidebar, not here.
          </p>
        </EmptyStateContent>
      </div>
    );
  }

  if (section === 'shared') {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <EmptyStateContent>
          <Users className="h-10 w-10 text-muted-foreground mb-5" />
          <h3 className="mb-2 text-lg font-semibold text-foreground">
            No shared files
          </h3>
          <p className="mb-6 text-sm text-muted-foreground leading-relaxed">
            Files shared with you or by you will appear here. Share a folder to collaborate with your team.
          </p>
        </EmptyStateContent>
      </div>
    );
  }

  if (section === 'trash') {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <EmptyStateContent>
          <Trash2 className="h-10 w-10 text-muted-foreground mb-5" />
          <h3 className="mb-2 text-lg font-semibold text-foreground">
            Trash is empty
          </h3>
          <p className="mb-6 text-sm text-muted-foreground leading-relaxed">
            Deleted files will appear here. You can restore them or permanently delete them.
          </p>
        </EmptyStateContent>
      </div>
    );
  }

  if (section === 'kloudboard-uploads') {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <EmptyStateContent>
          <Upload className="h-10 w-10 text-muted-foreground mb-5" />
          <h3 className="mb-2 text-lg font-semibold text-foreground">
            No uploads yet
          </h3>
          <p className="mb-6 text-sm text-muted-foreground leading-relaxed">
            This is where all your quick uploads appear - files from chat attachments,
            video uploads, and anything uploaded without selecting a folder.
          </p>
          {onUpload && (
            <Button
              onClick={onUpload}
              variant="dark"
              className="h-9 gap-2"
            >
              <Upload className="h-4 w-4" />
              Upload Files
            </Button>
          )}
        </EmptyStateContent>
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-center p-8">
      <EmptyStateContent>
        <FolderTree className="h-10 w-10 text-muted-foreground mb-5" />
        <h3 className="mb-2 text-lg font-semibold text-foreground">
          Organize your files
        </h3>
        <p className="mb-6 text-sm text-muted-foreground leading-relaxed">
          Create folders to build your own file structure.
          Upload files directly into folders to keep everything organized.
          Content others share with you appears under{" "}
          <span className="font-medium text-foreground">Shared</span> in the sidebar.
        </p>
        <div className="flex items-center justify-center gap-3">
          {onCreateFolder && (
            <Button
              onClick={onCreateFolder}
              variant="outline"
              className="h-9 gap-2"
            >
              <FolderPlus className="h-4 w-4" />
              New Folder
            </Button>
          )}
          {onUpload && (
            <Button
              onClick={onUpload}
              variant="dark"
              className="h-9 gap-2"
            >
              <Upload className="h-4 w-4" />
              Upload Files
            </Button>
          )}
        </div>
      </EmptyStateContent>
    </div>
  );
}
