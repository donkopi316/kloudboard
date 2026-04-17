export function buildBoardVideoUrl(videoId: string, boardId?: string | null): string {
  const normalizedVideoId = videoId.trim();
  if (!normalizedVideoId) {
    return "/board";
  }

  const params = new URLSearchParams({ video: normalizedVideoId });
  const normalizedBoardId = boardId?.trim();
  if (normalizedBoardId) {
    params.set("board", normalizedBoardId);
  }

  return `/board?${params.toString()}`;
}
