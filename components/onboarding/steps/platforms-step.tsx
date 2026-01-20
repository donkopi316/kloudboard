

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IconButton } from "../icon-button";
import { PLATFORM_OPTIONS } from "../config";

interface PlatformsStepProps {
  selectedPlatforms: string[];
  otherPlatformText: string;
  onTogglePlatform: (platformId: string) => void;
  onOtherTextChange: (text: string) => void;
}

export function PlatformsStep({
  selectedPlatforms,
  otherPlatformText,
  onTogglePlatform,
  onOtherTextChange,
}: PlatformsStepProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-foreground">
          Where do you publish your content?
        </h3>
        <p className="text-sm text-muted-foreground">
          Select all the platforms where you share your work
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {PLATFORM_OPTIONS.map((platform) => (
          <IconButton
            key={platform.id}
            id={platform.id}
            name={platform.name}
            iconName={platform.iconName}
            isSelected={selectedPlatforms.includes(platform.id)}
            onClick={() => onTogglePlatform(platform.id)}
          />
        ))}
      </div>

      {selectedPlatforms.includes("other") && (
        <div className="space-y-2">
          <Label htmlFor="other-platform">
            Please specify which other platforms you use
          </Label>
          <Input
            id="other-platform"
            placeholder="e.g., Reddit, Discord, etc."
            value={otherPlatformText}
            onChange={(e) => onOtherTextChange(e.target.value)}
          />
        </div>
      )}
    </div>
  );
}
