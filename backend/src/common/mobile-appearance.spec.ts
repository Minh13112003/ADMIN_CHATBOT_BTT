import { activeMobileTiles, editableMobileCategories, validManualTourLink, matchMobileTourLink } from './mobile-appearance';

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


describe('Editable mobile defaults', () => {
  it('includes all original Mobile categories for old configurations', () => {
    const extra = { label: 'Tour Tết 2027' };
    const categories = editableMobileCategories({ customCategories: false, categories: [extra] });
    expect(categories).toHaveLength(7);
    expect(categories[0]).toEqual(extra);
    expect(categories[1]).toMatchObject({ sourceMode: 'tour_of_the_year_2026', image: 'builtin:tour_year_2026.png' });
  });
  it('does not bring back removed defaults after publishing a custom list', () => {
    expect(editableMobileCategories({ customCategories: true, categories: [] })).toEqual([]);
  });
  it('only accepts HTTPS tour links on the company website', () => {
    expect(validManualTourLink('https://benthanhtourist.com/tour/du-lich-alaska')).toBe(true);
    expect(validManualTourLink('https://benthanhtourist.com.evil.example/tour/du-lich-alaska')).toBe(false);
    expect(validManualTourLink('https://benthanhtourist.com/')).toBe(false);
    expect(validManualTourLink('javascript:alert(1)')).toBe(false);
  });
});


describe('Lookup by BenThanh Tourist link', () => {
  const alaska = { name: 'Du Lịch Alaska (Mỹ - Canada): Du Thuyền Celebrity Edge - Alaska - Seattle - Ketchikan - Juneau - Skagway - Sông Băng - Victoria' };
  const japan = { name: 'Du lịch Nhật Bản: Tokyo - Osaka' };
  it('matches the slug of the company link against the API tour name', () => {
    expect(matchMobileTourLink([japan, alaska], 'https://benthanhtourist.com/tour/du-lich-alaska-my-canada-du-thuyen-celebrity-edge-alaska-seattle-ketchikan-juneau-skagway-song-bang-victoria')).toEqual([alaska]);
  });
  it('returns no unrelated tours or invalid URLs', () => {
    expect(matchMobileTourLink([japan], 'https://benthanhtourist.com/tour/du-lich-alaska')).toEqual([]);
    expect(matchMobileTourLink([alaska], 'https://benthanhtourist.com/tour/%FF')).toEqual([]);
  });
});
