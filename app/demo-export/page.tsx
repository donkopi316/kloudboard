"use client";

import { useState, useRef } from "react";
import { Download } from "lucide-react";
import {
  PaymentDemo,
  EconomyDemo,
  DriveDemo,
  ReviewDemo,
  ChatDemo,
  CalendarDemo,
  BoardDemo,
} from "@/components/landing/feature-demos";

const demos = [
  { id: "board", name: "Kanban Board", component: BoardDemo },
  { id: "payment", name: "Payment Distribution", component: PaymentDemo },
  { id: "chat", name: "Chat Environment", component: ChatDemo },
  { id: "economy", name: "Economy", component: EconomyDemo },
  { id: "drive", name: "Shared Drive", component: DriveDemo },
  { id: "review", name: "Media Review", component: ReviewDemo },
  { id: "calendar", name: "Calendar", component: CalendarDemo },
];

export default function DemoExportPage() {
  const [selectedDemo, setSelectedDemo] = useState(demos[0].id);
  const [isExporting, setIsExporting] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const currentDemo = demos.find((d) => d.id === selectedDemo);
  const DemoComponent = currentDemo?.component;

  const exportToPNG = async () => {
    if (!exportRef.current) return;

    setIsExporting(true);
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(exportRef.current, {
        cacheBust: true,
        pixelRatio: 3, 
        backgroundColor: 'transparent', 
      });
      
      const link = document.createElement('a');
      link.download = `${selectedDemo}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to export:', err);
      alert('Export failed. Please try using manual screenshot instead.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {}
      <div className="fixed top-0 left-0 right-0 bg-white border-b border-gray-200 p-4 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <h1 className="text-lg font-bold text-gray-900">Demo Export Tool</h1>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500">Select demo:</span>
            <select
              value={selectedDemo}
              onChange={(e) => setSelectedDemo(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium"
            >
              {demos.map((demo) => (
                <option key={demo.id} value={demo.id}>
                  {demo.name}
                </option>
              ))}
            </select>
            <button
              onClick={exportToPNG}
              disabled={isExporting}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-lg font-medium transition-colors"
            >
              <Download className="h-4 w-4" />
              {isExporting ? 'Exporting...' : 'Export PNG'}
            </button>
            <div className="text-xs text-gray-400 bg-gray-100 px-3 py-1 rounded">
              High Quality • 3x Resolution
            </div>
          </div>
        </div>
      </div>

      {}
      <div className="pt-24 pb-12 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              {currentDemo?.name}
            </h2>
            <p className="text-sm text-gray-500">
              Exporting card only (no background)
            </p>
          </div>
          
          {}
          <div className="flex items-center justify-center">
            <div ref={exportRef} id="export-area">
              {DemoComponent && <DemoComponent />}
            </div>
          </div>

          {}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm">
            <h3 className="font-semibold text-blue-900 mb-2">Export Instructions:</h3>
            <ol className="list-decimal list-inside space-y-1 text-blue-800">
              <li>Select a demo from the dropdown above</li>
              <li><strong>Click "Export PNG" button</strong> for automatic export (3x resolution, transparent bg)</li>
              <li>Only the demo card is exported (no extra padding or wrapper)</li>
              <li>File will be saved as: <code className="bg-blue-100 px-1 py-0.5 rounded">{selectedDemo}.png</code></li>
              <li>Repeat for all 7 demos</li>
            </ol>
            <div className="mt-3 text-xs text-blue-700">
              💡 <strong>Note:</strong> Cards have their own white backgrounds with rounded corners and shadows built-in
            </div>
          </div>
        </div>
      </div>

      {}
      <div className="max-w-7xl mx-auto px-6 pb-12">
        <details className="bg-white rounded-lg p-4">
          <summary className="cursor-pointer font-semibold text-gray-700">
            View All Demos (Grid)
          </summary>
          <div className="grid grid-cols-1 gap-8 mt-6">
            {demos.map((demo) => {
              const Demo = demo.component;
              return (
                <div key={demo.id} className="border-t pt-6">
                  <h3 className="text-lg font-bold mb-4 text-gray-900">{demo.name}</h3>
                  <div className="flex justify-center">
                    <Demo />
                  </div>
                </div>
              );
            })}
          </div>
        </details>
      </div>
    </div>
  );
}
