"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DriveFile } from "@/lib/types/drive.types";

interface RenameModalProps {
  file: DriveFile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRename: (fileId: string, newName: string) => Promise<void>;
}

export function RenameModal({ file, open, onOpenChange, onRename }: RenameModalProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (file) {
      const lastDot = file.name.lastIndexOf(".");
      if (lastDot > 0 && file.type === "file") {
        setName(file.name.substring(0, lastDot));
      } else {
        setName(file.name);
      }
    }
  }, [file]);

  const getExtension = () => {
    if (!file || file.type === "folder") return "";
    const lastDot = file.name.lastIndexOf(".");
    return lastDot > 0 ? file.name.substring(lastDot) : "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !name.trim()) return;

    setLoading(true);
    try {
      const extension = getExtension();
      const newName = file.type === "folder" ? name.trim() : name.trim() + extension;
      await onRename(file.id, newName);
    } finally {
      setLoading(false);
    }
  };

  const extension = getExtension();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rename {file?.type === "folder" ? "folder" : "file"}</DialogTitle>
          <DialogDescription>
            Enter a new name for this {file?.type === "folder" ? "folder" : "file"}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <div className="flex items-center gap-1">
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter name"
                  autoFocus
                  className="flex-1"
                />
                {extension && (
                  <span className="text-sm text-muted-foreground">{extension}</span>
                )}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || loading}>
              {loading ? "Renaming..." : "Rename"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
