"use client";

import { PageHeader } from '@/components/ui/page-header';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Section } from '@/components/ui/section';
import { ProjectCard } from '@/components/ui/project-card';
import { StatsCard } from '@/components/ui/stats-card';
import { FeatureCard } from '@/components/ui/feature-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { AccentBadge } from '@/components/ui/accent-badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ProgressBar } from '@/components/ui/progress-bar';
import { AvatarGroup } from '@/components/ui/avatar-group';
import { Button } from '@/components/ui/button';
import {
  Palette,
  Plus,
  FolderOpen,
  Video,
  FileText,
  Users,
  Zap,
  Target,
  TrendingUp,
  Sparkles,
  Inbox,
} from 'lucide-react';

export default function DesignShowcasePage() {
  const mockUsers = [
    { id: '1', name: 'John Doe', avatar: '' },
    { id: '2', name: 'Jane Smith', avatar: '' },
    { id: '3', name: 'Bob Johnson', avatar: '' },
    { id: '4', name: 'Alice Williams', avatar: '' },
  ];

  return (
    <>
      <PageHeader
        title="Design System Showcase"
        description="Explore all components and patterns in the ContentCRM design system"
        icon={Palette}
        breadcrumbs={
          <Breadcrumb
            items={[
              { label: 'Dashboard', href: '/dashboard' },
              { label: 'Design Showcase' },
            ]}
          />
        }
        actions={
          <Button className="btn-primary">
            <Plus className="w-4 h-4 mr-2" />
            Create Something
          </Button>
        }
      />

      <div className="page-container space-y-12">
        <Section
          title="Stats Cards"
          description="Display key metrics and statistics with optional trend indicators"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatsCard
              label="Total Projects"
              value="24"
              icon={FolderOpen}
              trend={{ value: 12, isPositive: true }}
            />
            <StatsCard
              label="Videos Created"
              value="156"
              icon={Video}
              trend={{ value: 8, isPositive: true }}
            />
            <StatsCard
              label="Team Members"
              value="12"
              icon={Users}
              trend={{ value: 3, isPositive: false }}
            />
          </div>
        </Section>

        <Section
          title="Status Badges"
          description="Color-coded badges for displaying status and progress"
        >
          <div className="flex flex-wrap gap-3">
            <StatusBadge status="on-track" />
            <StatusBadge status="at-risk" />
            <StatusBadge status="off-track" />
            <StatusBadge status="complete" />
            <StatusBadge status="pending" />
            <StatusBadge status="in-progress" />
          </div>
        </Section>

        <Section
          title="Accent Badges"
          description="Colorful badges for categorization and visual variety"
        >
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium mb-2">Subtle Variant</p>
              <div className="flex flex-wrap gap-2">
                <AccentBadge color="red" variant="subtle">Design</AccentBadge>
                <AccentBadge color="orange" variant="subtle">Marketing</AccentBadge>
                <AccentBadge color="yellow" variant="subtle">Research</AccentBadge>
                <AccentBadge color="green" variant="subtle">Development</AccentBadge>
                <AccentBadge color="teal" variant="subtle">Analytics</AccentBadge>
                <AccentBadge color="sky" variant="subtle">Social Media</AccentBadge>
                <AccentBadge color="purple" variant="subtle">Creative</AccentBadge>
                <AccentBadge color="pink" variant="subtle">Content</AccentBadge>
              </div>
            </div>
            <div>
              <p className="text-sm font-medium mb-2">Outline Variant</p>
              <div className="flex flex-wrap gap-2">
                <AccentBadge color="red" variant="outline">High Priority</AccentBadge>
                <AccentBadge color="orange" variant="outline">Medium Priority</AccentBadge>
                <AccentBadge color="green" variant="outline">Low Priority</AccentBadge>
              </div>
            </div>
          </div>
        </Section>

        <Section
          title="Project Cards"
          description="Cards for displaying projects, items, or content"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ProjectCard
              title="Q1 Marketing Campaign"
              description="Social media content and promotional videos for Q1 2024"
              icon={FolderOpen}
              iconColor="text-purple-500"
              variant="elevated"
            >
              <div className="flex items-center justify-between">
                <AvatarGroup users={mockUsers.slice(0, 3)} size="sm" />
                <StatusBadge status="on-track" />
              </div>
            </ProjectCard>
            <ProjectCard
              title="Product Launch Videos"
              description="Video series for new product launch"
              icon={Video}
              iconColor="text-blue-500"
              variant="elevated"
            >
              <div className="flex items-center justify-between">
                <AvatarGroup users={mockUsers.slice(0, 2)} size="sm" />
                <StatusBadge status="at-risk" />
              </div>
            </ProjectCard>
            <ProjectCard
              title="Tutorial Series"
              description="Educational content for customers"
              icon={FileText}
              iconColor="text-green-500"
              variant="elevated"
            >
              <div className="flex items-center justify-between">
                <AvatarGroup users={mockUsers} size="sm" max={3} />
                <StatusBadge status="complete" />
              </div>
            </ProjectCard>
          </div>
        </Section>

        <Section
          title="Feature Cards"
          description="Highlight features, capabilities, or actions"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <FeatureCard
              icon={Target}
              iconColor="text-red-500"
              title="Goal Tracking"
              description="Set and track content goals and milestones"
            />
            <FeatureCard
              icon={TrendingUp}
              iconColor="text-green-500"
              title="Analytics"
              description="Track performance and optimize content"
            />
            <FeatureCard
              icon={Sparkles}
              iconColor="text-purple-500"
              title="Templates"
              description="Use pre-built templates to speed up workflow"
            />
          </div>
        </Section>

        <Section
          title="Progress Bars"
          description="Show completion status and progress"
        >
          <div className="space-y-4 max-w-2xl">
            <div>
              <p className="text-sm font-medium mb-2">Default</p>
              <ProgressBar value={75} showLabel variant="default" />
            </div>
            <div>
              <p className="text-sm font-medium mb-2">Success</p>
              <ProgressBar value={90} showLabel variant="success" />
            </div>
            <div>
              <p className="text-sm font-medium mb-2">Warning</p>
              <ProgressBar value={45} showLabel variant="warning" />
            </div>
            <div>
              <p className="text-sm font-medium mb-2">Danger</p>
              <ProgressBar value={20} showLabel variant="danger" />
            </div>
            <div>
              <p className="text-sm font-medium mb-2">Small Size</p>
              <ProgressBar value={60} size="sm" variant="default" />
            </div>
          </div>
        </Section>

        <Section
          title="Buttons"
          description="Button variants and styles"
        >
          <div className="flex flex-wrap gap-4">
            <Button className="btn-primary">Primary Button</Button>
            <Button className="btn-secondary">Secondary Button</Button>
            <Button className="btn-ghost">Ghost Button</Button>
            <Button variant="destructive">Destructive</Button>
            <Button variant="outline">Outline</Button>
            <Button size="sm">Small</Button>
            <Button size="lg">Large</Button>
          </div>
        </Section>

        <Section
          title="Empty State"
          description="Display when there's no content to show"
        >
          <div className="card-elevated">
            <EmptyState
              icon={Inbox}
              title="No projects yet"
              description="Get started by creating your first project. Projects help you organize your content and collaborate with your team."
              action={{
                label: 'Create Project',
                onClick: () => alert('Create project clicked!'),
              }}
            />
          </div>
        </Section>

        <Section
          title="Card Variants"
          description="Different card styles for various use cases"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card-elevated p-6">
              <h3 className="font-semibold text-lg mb-2">Elevated Card</h3>
              <p className="text-sm text-muted-foreground">
                This card has a subtle shadow that elevates on hover. Perfect for interactive
                elements and clickable items.
              </p>
            </div>
            <div className="card-flat p-6">
              <h3 className="font-semibold text-lg mb-2">Flat Card</h3>
              <p className="text-sm text-muted-foreground">
                This card has no shadow, just a border. Great for static content and nested
                cards.
              </p>
            </div>
          </div>
        </Section>

        <Section
          title="Color Palette"
          description="Brand colors and accent colors used throughout the application"
        >
          <div className="space-y-6">
            <div>
              <h3 className="font-semibold mb-3">Brand Colors</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <div className="h-20 rounded-lg bg-primary" />
                  <p className="text-sm font-medium">Primary Blue</p>
                  <p className="text-xs text-muted-foreground">#006CFF</p>
                </div>
                <div className="space-y-2">
                  <div className="h-20 rounded-lg bg-[hsl(var(--primary-hover))]" />
                  <p className="text-sm font-medium">Dark Blue</p>
                  <p className="text-xs text-muted-foreground">#0053CC</p>
                </div>
                <div className="space-y-2">
                  <div className="h-20 rounded-lg bg-[hsl(var(--primary-light))]" />
                  <p className="text-sm font-medium">Light Blue</p>
                  <p className="text-xs text-muted-foreground">#4AA8FF</p>
                </div>
                <div className="space-y-2">
                  <div className="h-20 rounded-lg bg-secondary border border-border" />
                  <p className="text-sm font-medium">Soft Gray</p>
                  <p className="text-xs text-muted-foreground">#F5F5F5</p>
                </div>
              </div>
            </div>
            <div>
              <h3 className="font-semibold mb-3">Accent Colors</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
                {[
                  { name: 'Red', color: 'var(--accent-red)' },
                  { name: 'Orange', color: 'var(--accent-orange)' },
                  { name: 'Yellow', color: 'var(--accent-yellow)' },
                  { name: 'Green', color: 'var(--accent-green)' },
                  { name: 'Teal', color: 'var(--accent-teal)' },
                  { name: 'Sky', color: 'var(--accent-sky)' },
                  { name: 'Purple', color: 'var(--accent-purple)' },
                  { name: 'Pink', color: 'var(--accent-pink)' },
                ].map((color) => (
                  <div key={color.name} className="space-y-2">
                    <div
                      className="h-16 rounded-lg"
                      style={{ backgroundColor: `hsl(${color.color})` }}
                    />
                    <p className="text-sm font-medium">{color.name}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Section>
      </div>
    </>
  );
}
