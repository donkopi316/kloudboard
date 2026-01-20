

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IconButton } from "../icon-button";
import { AVAILABLE_TOOLS } from "../config";

interface ToolsStepProps {
  selectedTools: string[];
  otherToolText: string;
  onToggleTool: (toolId: string) => void;
  onOtherTextChange: (text: string) => void;
}

export function ToolsStep({
  selectedTools,
  otherToolText,
  onToggleTool,
  onOtherTextChange,
}: ToolsStepProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-gray-900">
          What tools are you already using?
        </h3>
        <p className="text-base text-gray-600">
          Select all the tools your team currently works with
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {AVAILABLE_TOOLS.map((tool) => (
          <IconButton
            key={tool.id}
            id={tool.id}
            name={tool.name}
            iconName={tool.iconName}
            customIcon={tool.customIcon}
            isSelected={selectedTools.includes(tool.id)}
            onClick={() => onToggleTool(tool.id)}
          />
        ))}
      </div>

      {selectedTools.includes("other") && (
        <div className="space-y-2">
          <Label htmlFor="other-tool">
            Please specify which other tools you use
          </Label>
          <Input
            id="other-tool"
            placeholder="e.g., Asana, Basecamp, etc."
            value={otherToolText}
            onChange={(e) => onOtherTextChange(e.target.value)}
          />
        </div>
      )}
    </div>
  );
}
