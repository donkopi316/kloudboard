/**
 * fix-orphaned-stages.ts
 *
 * One-time migration: links kanban_stages (and optionally videos) that have
 * board_id = NULL to their project's default board.
 *
 * Usage:
 *   npx tsx scripts/fix-orphaned-stages.ts [--dry-run]
 *
 * Requires env vars:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve } from "path";

// Load env from .env.local (no dotenv dependency needed)
function loadEnvFile(filename: string) {
  try {
    const content = readFileSync(resolve(process.cwd(), filename), "utf-8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // file not found — skip
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const dryRun = process.argv.includes("--dry-run");

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env"
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey);

async function main() {
  console.log(dryRun ? "=== DRY RUN ===" : "=== LIVE RUN ===");

  // 1. Find all stages with board_id IS NULL
  const { data: orphanedStages, error: stagesErr } = await supabase
    .from("kanban_stages")
    .select("id, project_id, name")
    .is("board_id", null);

  if (stagesErr) {
    console.error("Failed to query orphaned stages:", stagesErr.message);
    process.exit(1);
  }

  if (!orphanedStages || orphanedStages.length === 0) {
    console.log("No orphaned stages found. Nothing to do.");
    return;
  }

  console.log(`Found ${orphanedStages.length} orphaned stage(s).`);

  // 2. Group by project_id
  const byProject = new Map<string, typeof orphanedStages>();
  for (const stage of orphanedStages) {
    const list = byProject.get(stage.project_id) ?? [];
    list.push(stage);
    byProject.set(stage.project_id, list);
  }

  console.log(`Across ${byProject.size} project(s).\n`);

  let totalFixed = 0;

  for (const [projectId, stages] of byProject) {
    // 3. Find the first (oldest) board for this project
    const { data: boards, error: boardsErr } = await supabase
      .from("boards")
      .select("id, name")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true })
      .limit(1);

    if (boardsErr) {
      console.warn(
        `  [${projectId}] Failed to fetch boards: ${boardsErr.message} — skipping`
      );
      continue;
    }

    if (!boards || boards.length === 0) {
      console.warn(
        `  [${projectId}] No boards found — ${stages.length} stage(s) cannot be linked. Skipping.`
      );
      continue;
    }

    const targetBoard = boards[0];
    const stageIds = stages.map((s) => s.id);
    const stageNames = stages.map((s) => s.name).join(", ");

    console.log(
      `  [${projectId}] Linking ${stages.length} stage(s) (${stageNames}) → board "${targetBoard.name}" (${targetBoard.id})`
    );

    if (!dryRun) {
      // Find the current max order_index on the target board to avoid
      // unique constraint violations on (project_id, board_id, order_index).
      const { data: existingStages } = await supabase
        .from("kanban_stages")
        .select("order_index")
        .eq("project_id", projectId)
        .eq("board_id", targetBoard.id)
        .order("order_index", { ascending: false })
        .limit(1);

      let nextOrder = (existingStages?.[0]?.order_index ?? 0) + 1;

      let updated = 0;
      for (const stage of stages) {
        const { error: updateErr } = await supabase
          .from("kanban_stages")
          .update({ board_id: targetBoard.id, order_index: nextOrder })
          .eq("id", stage.id);

        if (updateErr) {
          console.error(`    ✗ Failed to update stage "${stage.name}": ${updateErr.message}`);
        } else {
          updated++;
          nextOrder++;
        }
      }
      console.log(`    ✓ Updated ${updated}/${stages.length} stage(s)`);
    }

    totalFixed += stages.length;
  }

  // 4. Also fix videos with board_id IS NULL that have a kanban_stage_id
  //    (link them to the same board as their stage)
  const { data: orphanedVideos, error: videosErr } = await supabase
    .from("videos")
    .select("id, project_id, kanban_stage_id")
    .is("board_id", null)
    .not("kanban_stage_id", "is", null);

  if (!videosErr && orphanedVideos && orphanedVideos.length > 0) {
    console.log(`\nFound ${orphanedVideos.length} video(s) with board_id = NULL but have a kanban_stage_id.`);

    // Get the board_id for each stage
    const stageIds = [...new Set(orphanedVideos.map((v) => v.kanban_stage_id))];
    const { data: stagesWithBoard } = await supabase
      .from("kanban_stages")
      .select("id, board_id")
      .in("id", stageIds);

    const stageToBoardMap = new Map(
      (stagesWithBoard ?? [])
        .filter((s) => s.board_id)
        .map((s) => [s.id, s.board_id])
    );

    // Group videos by target board_id
    const videosByBoard = new Map<string, string[]>();
    for (const video of orphanedVideos) {
      const boardId = stageToBoardMap.get(video.kanban_stage_id);
      if (!boardId) continue;
      const list = videosByBoard.get(boardId) ?? [];
      list.push(video.id);
      videosByBoard.set(boardId, list);
    }

    for (const [boardId, videoIds] of videosByBoard) {
      console.log(`  Linking ${videoIds.length} video(s) → board ${boardId}`);
      if (!dryRun) {
        const { error: updateErr } = await supabase
          .from("videos")
          .update({ board_id: boardId })
          .in("id", videoIds);

        if (updateErr) {
          console.error(`    ✗ Failed to update videos: ${updateErr.message}`);
        } else {
          console.log(`    ✓ Updated ${videoIds.length} video(s)`);
        }
      }
    }
  }

  console.log(
    `\nDone. ${dryRun ? "Would fix" : "Fixed"} ${totalFixed} orphaned stage(s).`
  );
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
