"use client";

import { useState } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface BoardTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  previewImage: string;
  tags: string[];
  isBlank?: boolean;
}

const BOARD_TEMPLATES: BoardTemplate[] = [
  {
    id: "blank",
    name: "Blank Board",
    description: "Start from scratch",
    category: "general",
    previewImage: "/templates/blank-board.png",
    tags: ["basic"],
    isBlank: true
  },
  {
    id: "content-calendar",
    name: "Content Calendar",
    description: "Plan and organize your content schedule",
    category: "content",
    previewImage: "/templates/content-calendar.png",
    tags: ["planning", "social media"]
  },
  {
    id: "video-production",
    name: "Video Production Board",
    description: "Manage video projects from concept to publish",
    category: "content",
    previewImage: "/templates/video-production.png",
    tags: ["video", "production"]
  },
  {
    id: "brand-campaign",
    name: "Brand Campaign Tracker",
    description: "Track brand campaigns across platforms",
    category: "marketing",
    previewImage: "/templates/brand-campaign.png",
    tags: ["campaigns", "branding"]
  },
  {
    id: "influencer-outreach",
    name: "Influencer Outreach",
    description: "Manage influencer partnerships and collaborations",
    category: "marketing",
    previewImage: "/templates/influencer-outreach.png",
    tags: ["influencers", "partnerships"]
  },
  {
    id: "analytics-dashboard",
    name: "Analytics Dashboard",
    description: "Track performance metrics and KPIs",
    category: "analytics",
    previewImage: "/templates/analytics-dashboard.png",
    tags: ["metrics", "reporting"]
  },
  {
    id: "project-roadmap",
    name: "Project Roadmap",
    description: "Plan project milestones and deadlines",
    category: "planning",
    previewImage: "/templates/project-roadmap.png",
    tags: ["roadmap", "milestones"]
  },
  {
    id: "team-collaboration",
    name: "Team Collaboration Hub",
    description: "Central hub for team coordination",
    category: "team",
    previewImage: "/templates/team-collaboration.png",
    tags: ["team", "collaboration"]
  }
];

const CATEGORIES = [
  { id: "all", name: "All Templates", count: BOARD_TEMPLATES.length },
  { id: "general", name: "General", count: BOARD_TEMPLATES.filter(t => t.category === "general").length },
  { id: "content", name: "Content Creation", count: BOARD_TEMPLATES.filter(t => t.category === "content").length },
  { id: "marketing", name: "Marketing", count: BOARD_TEMPLATES.filter(t => t.category === "marketing").length },
  { id: "analytics", name: "Analytics", count: BOARD_TEMPLATES.filter(t => t.category === "analytics").length },
  { id: "planning", name: "Planning", count: BOARD_TEMPLATES.filter(t => t.category === "planning").length },
  { id: "team", name: "Team Management", count: BOARD_TEMPLATES.filter(t => t.category === "team").length },
];

export default function BoardTemplatesPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  const filteredTemplates = BOARD_TEMPLATES.filter(template => {
    const matchesSearch = template.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         template.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         template.tags.some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesCategory = selectedCategory === "all" || template.category === selectedCategory;
    
    return matchesSearch && matchesCategory;
  });

  const handleUseTemplate = (template: BoardTemplate) => {
    console.log("Using template:", template);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto">
        {}
        <div className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Select a Board Template</h1>
              <p className="text-sm text-gray-600 mt-1">
                Get a headstart with one of our customizable templates.
              </p>
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex h-[calc(100vh-80px)]">
          {}
          <div className="w-64 bg-white border-r border-gray-200 p-4">
            {}
            <div className="relative mb-6">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="Search templates"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {}
            <div>
              <h3 className="text-sm font-medium text-gray-900 mb-3">Type</h3>
              <div className="space-y-1">
                {CATEGORIES.map((category) => (
                  <button
                    key={category.id}
                    onClick={() => setSelectedCategory(category.id)}
                    className={cn(
                      "flex items-center justify-between w-full px-3 py-2 text-sm rounded-md transition-colors",
                      selectedCategory === category.id
                        ? "bg-gray-100 text-gray-900 font-medium"
                        : "text-gray-600 hover:bg-gray-50"
                    )}
                  >
                    <span>{category.name}</span>
                    <span className="text-xs text-gray-400">{category.count}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {}
          <div className="flex-1 p-6 overflow-y-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredTemplates.map((template) => (
                <div
                  key={template.id}
                  className="bg-white rounded-lg border border-gray-200 overflow-hidden hover:shadow-md transition-shadow"
                >
                  {}
                  <div className="aspect-video bg-gradient-to-br from-gray-100 to-gray-200 relative">
                    {template.isBlank ? (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-16 h-16 bg-primary/10 rounded-lg flex items-center justify-center">
                          <svg className="w-8 h-8 text-primary" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
                          </svg>
                        </div>
                      </div>
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-full h-full bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
                          <div className="text-center">
                            <div className="w-12 h-12 bg-primary/20 rounded-lg mx-auto mb-2 flex items-center justify-center">
                              <svg className="w-6 h-6 text-primary" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
                              </svg>
                            </div>
                            <div className="text-xs text-primary font-medium">Board Preview</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {}
                  <div className="p-4">
                    <div className="mb-3">
                      <h3 className="font-medium text-gray-900 mb-1">{template.name}</h3>
                      <p className="text-sm text-gray-600">{template.description}</p>
                    </div>

                    {}
                    <div className="flex flex-wrap gap-1 mb-4">
                      {template.tags.slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center px-2 py-1 rounded text-xs bg-gray-100 text-gray-600"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    {}
                    <Button
                      onClick={() => handleUseTemplate(template)}
                      className={cn(
                        "w-full h-8 text-xs",
                        template.isBlank
                          ? "bg-gray-900 hover:bg-gray-800 text-white"
                          : "bg-primary hover:bg-primary/90 text-white"
                      )}
                    >
                      {template.isBlank ? "Start from scratch" : "Use Template"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {}
            {filteredTemplates.length === 0 && (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Search className="w-6 h-6 text-gray-400" />
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">No templates found</h3>
                <p className="text-gray-600">Try adjusting your search or browse different categories.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
