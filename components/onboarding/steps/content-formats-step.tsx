

import { CONTENT_FORMAT_OPTIONS } from "../config";

interface ContentFormatsStepProps {
  selectedFormats: string[];
  onToggleFormat: (formatId: string) => void;
}

export function ContentFormatsStep({
  selectedFormats,
  onToggleFormat,
}: ContentFormatsStepProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-gray-900">
          What content formats do you create?
        </h3>
        <p className="text-base text-gray-600">
          Choose all the types of content you produce
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {CONTENT_FORMAT_OPTIONS.map((format) => {
          const isSelected = selectedFormats.includes(format.id);
          return (
            <button
              key={format.id}
              onClick={() => onToggleFormat(format.id)}
              type="button"
              className={`
                h-auto p-4 rounded-lg text-left transition-all
                ${
                  isSelected
                    ? "bg-[#2463EB] border-0"
                    : "bg-white border border-gray-200 hover:border-gray-300"
                }
              `}
            >
              <div className="flex flex-col items-start space-y-1">
                <span
                  className={`text-base font-semibold ${
                    isSelected ? "text-white" : "text-gray-900"
                  }`}
                >
                  {format.name}
                </span>
                {format.description && (
                  <span
                    className={`text-sm ${
                      isSelected
                        ? "text-white/80"
                        : "text-gray-500"
                    }`}
                  >
                    {format.description}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
