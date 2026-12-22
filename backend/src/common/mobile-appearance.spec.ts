import { activeMobileTiles } from './mobile-appearance';

describe('Mobile appearance schedule', () => {
  it('includes both boundary days and preserves the configured order', () => {
    const tiles = [
      { enabled: true, start: '2026-12-21', end: '2026-12-21' },
      { enabled: false },
      { enabled: true, start: '2026-12-22' },
      { enabled: true, end: '2026-12-20' },
      { enabled: true },
    ];
    expect(activeMobileTiles(tiles, '2026-12-21')).toEqual([tiles[0], tiles[4]]);
  });
});
