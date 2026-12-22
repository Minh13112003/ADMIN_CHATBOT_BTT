export type ScheduledTile = { enabled: boolean; start?: string; end?: string };
export function activeMobileTiles<T extends ScheduledTile>(tiles: T[], today: string): T[] {
  return tiles.filter(tile => tile.enabled && (!tile.start || tile.start <= today) && (!tile.end || tile.end >= today));
}
