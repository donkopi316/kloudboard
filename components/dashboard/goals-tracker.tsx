"use client";

import { useState, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SocialPlatform, PLATFORM_CONFIGS, formatNumber, formatRevenue } from "@/lib/types/social.types";
import { cn } from "@/lib/utils";
import {
  Target,
  Plus,
  Trash2,
  TrendingUp,
  Trophy,
  Flame,
  Zap,
  Eye,
  Users,
  DollarSign,
  Clock,
  Heart,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { SiYoutube, SiInstagram, SiTiktok, SiFacebook, SiX } from "react-icons/si";

interface Goal {
  id: string;
  metric: string;
  platform: SocialPlatform | "all";
  target: number;
  current: number;
  deadline?: string;
  createdAt: string;
}

interface GoalsTrackerProps {
  data: any[];
  platforms: SocialPlatform[];
  colors: Record<SocialPlatform, string>;
}

const METRICS = [
  { id: "views", label: "Views", key: "total_views", icon: Eye, format: formatNumber },
  { id: "subscribers", label: "Followers", key: "subscribers_count", icon: Users, format: formatNumber },
  { id: "revenue", label: "Revenue", key: "estimated_revenue", icon: DollarSign, format: formatRevenue },
  { id: "watch_hours", label: "Watch Hours", key: "total_watch_hours", icon: Clock, format: (v: number) => `${formatNumber(v)} hrs` },
  { id: "likes", label: "Likes", key: "likes_count", icon: Heart, format: formatNumber },
];

const platformIcons: Record<SocialPlatform | "all", React.ReactNode> = {
  youtube: <SiYoutube className="h-4 w-4 text-red-600" />,
  instagram: <SiInstagram className="h-4 w-4 text-pink-600" />,
  tiktok: <SiTiktok className="h-4 w-4" />,
  facebook: <SiFacebook className="h-4 w-4 text-blue-600" />,
  twitter: <SiX className="h-4 w-4" />,
  all: <Target className="h-4 w-4 text-primary" />,
};

const DEMO_GOALS: Goal[] = [
  {
    id: "1",
    metric: "subscribers",
    platform: "all",
    target: 100000,
    current: 75000,
    deadline: "2025-12-31",
    createdAt: "2025-01-01",
  },
  {
    id: "2",
    metric: "views",
    platform: "youtube",
    target: 1000000,
    current: 650000,
    deadline: "2025-06-30",
    createdAt: "2025-01-01",
  },
  {
    id: "3",
    metric: "revenue",
    platform: "all",
    target: 10000,
    current: 4500,
    createdAt: "2025-01-01",
  },
];

export function GoalsTracker({ data, platforms, colors }: GoalsTrackerProps) {
  const [goals, setGoals] = useState<Goal[]>(DEMO_GOALS);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newGoal, setNewGoal] = useState({
    metric: "subscribers",
    platform: "all" as SocialPlatform | "all",
    target: "",
    deadline: "",
  });

  const currentValues = useMemo(() => {
    const values: Record<string, Record<SocialPlatform | "all", number>> = {};

    METRICS.forEach((metric) => {
      values[metric.id] = { all: 0 } as Record<SocialPlatform | "all", number>;
      platforms.forEach((p) => (values[metric.id][p] = 0));

      data.forEach((item) => {
        platforms.forEach((platform) => {
          if (item[platform]?.[metric.key]) {
            values[metric.id][platform] += item[platform][metric.key];
            values[metric.id].all += item[platform][metric.key];
          }
        });
      });
    });

    return values;
  }, [data, platforms]);

  const goalsWithProgress = useMemo(() => {
    return goals.map((goal) => ({
      ...goal,
      current: currentValues[goal.metric]?.[goal.platform] || goal.current,
    }));
  }, [goals, currentValues]);

  const addGoal = () => {
    if (!newGoal.target) return;

    const goal: Goal = {
      id: Date.now().toString(),
      metric: newGoal.metric,
      platform: newGoal.platform,
      target: parseFloat(newGoal.target),
      current: currentValues[newGoal.metric]?.[newGoal.platform] || 0,
      deadline: newGoal.deadline || undefined,
      createdAt: new Date().toISOString(),
    };

    setGoals((prev) => [...prev, goal]);
    setNewGoal({ metric: "subscribers", platform: "all", target: "", deadline: "" });
    setIsDialogOpen(false);
  };

  const removeGoal = (id: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== id));
  };

  const getProgressColor = (progress: number) => {
    if (progress >= 100) return "bg-green-500";
    if (progress >= 75) return "bg-emerald-500";
    if (progress >= 50) return "bg-yellow-500";
    if (progress >= 25) return "bg-orange-500";
    return "bg-red-500";
  };

  const getStatusBadge = (goal: Goal) => {
    const progress = (goal.current / goal.target) * 100;
    
    if (progress >= 100) {
      return (
        <Badge className="bg-green-100 text-green-700 hover:bg-green-100 gap-1">
          <Trophy className="h-3 w-3" />
          Achieved!
        </Badge>
      );
    }

    if (goal.deadline) {
      const daysLeft = Math.ceil(
        (new Date(goal.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      );

      if (daysLeft < 0) {
        return (
          <Badge variant="destructive" className="gap-1">
            <AlertCircle className="h-3 w-3" />
            Overdue
          </Badge>
        );
      }

      if (daysLeft <= 7) {
        return (
          <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100 gap-1">
            <Flame className="h-3 w-3" />
            {daysLeft}d left
          </Badge>
        );
      }
    }

    if (progress >= 75) {
      return (
        <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100 gap-1">
          <Zap className="h-3 w-3" />
          Almost there!
        </Badge>
      );
    }

    return (
      <Badge variant="secondary" className="gap-1">
        <TrendingUp className="h-3 w-3" />
        In progress
      </Badge>
    );
  };

  return (
    <Card className="border-border/50 bg-card/50 backdrop-blur-sm shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-xl font-semibold tracking-tight flex items-center gap-2">
              <Target className="h-5 w-5 text-primary" />
              Goals & Milestones
            </CardTitle>
            <CardDescription>
              Track your progress towards your targets
            </CardDescription>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-2">
                <Plus className="h-4 w-4" />
                Add Goal
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New Goal</DialogTitle>
                <DialogDescription>
                  Set a target to track your progress
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Metric</Label>
                  <Select
                    value={newGoal.metric}
                    onValueChange={(v) => setNewGoal((prev) => ({ ...prev, metric: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {METRICS.map((metric) => (
                        <SelectItem key={metric.id} value={metric.id}>
                          <div className="flex items-center gap-2">
                            <metric.icon className="h-4 w-4" />
                            {metric.label}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Platform</Label>
                  <Select
                    value={newGoal.platform}
                    onValueChange={(v) => setNewGoal((prev) => ({ ...prev, platform: v as SocialPlatform | "all" }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        <div className="flex items-center gap-2">
                          <Target className="h-4 w-4" />
                          All Platforms
                        </div>
                      </SelectItem>
                      {platforms.map((platform) => (
                        <SelectItem key={platform} value={platform}>
                          <div className="flex items-center gap-2">
                            {platformIcons[platform]}
                            {PLATFORM_CONFIGS[platform]?.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Target Value</Label>
                  <Input
                    type="number"
                    placeholder="e.g., 100000"
                    value={newGoal.target}
                    onChange={(e) => setNewGoal((prev) => ({ ...prev, target: e.target.value }))}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Deadline (optional)</Label>
                  <Input
                    type="date"
                    value={newGoal.deadline}
                    onChange={(e) => setNewGoal((prev) => ({ ...prev, deadline: e.target.value }))}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={addGoal} disabled={!newGoal.target}>
                  Create Goal
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>

      <CardContent className="pt-0">
        {goalsWithProgress.length > 0 ? (
          <div className="space-y-4">
            {goalsWithProgress.map((goal) => {
              const metric = METRICS.find((m) => m.id === goal.metric);
              const progress = Math.min((goal.current / goal.target) * 100, 100);
              const remaining = goal.target - goal.current;

              return (
                <div
                  key={goal.id}
                  className="p-4 rounded-xl border border-border/50 bg-muted/20 hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        {platformIcons[goal.platform]}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {metric?.label} Goal
                          </span>
                          {getStatusBadge(goal)}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {goal.platform === "all"
                            ? "All platforms"
                            : PLATFORM_CONFIGS[goal.platform]?.name}
                          {goal.deadline && (
                            <span className="ml-2">
                              • Due {new Date(goal.deadline).toLocaleDateString()}
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => removeGoal(goal.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-mono font-medium">
                        {metric?.format(goal.current)}
                      </span>
                      <span className="text-muted-foreground">
                        Target: {metric?.format(goal.target)}
                      </span>
                    </div>
                    <div className="relative">
                      <Progress value={progress} className="h-3" />
                      <div
                        className={cn(
                          "absolute top-0 left-0 h-3 rounded-full transition-all",
                          getProgressColor(progress)
                        )}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{progress.toFixed(1)}% complete</span>
                      {remaining > 0 ? (
                        <span>{metric?.format(remaining)} to go</span>
                      ) : (
                        <span className="text-green-600 font-medium flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          Goal achieved!
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
              <Target className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="font-medium mb-1">No goals yet</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Set your first goal to start tracking progress
            </p>
            <Button size="sm" onClick={() => setIsDialogOpen(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              Create Goal
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
