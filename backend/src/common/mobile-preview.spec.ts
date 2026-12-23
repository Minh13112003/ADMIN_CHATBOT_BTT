import { chuanTenDanhMuc, htmlSangDoan, previewTour, previewTourDetail } from './mobile-preview';

describe('Mobile preview', () => {
  it('turns website HTML into plain paragraphs without tags or scripts', () => {
    const html = '<p>Ngày 1&nbsp;<b>Sài Gòn</b></p><script>alert(1)</script><ul><li>Vé máy bay</li><li>Khách sạn &amp; ăn sáng</li></ul><img src=x onerror=alert(1)>';
    expect(htmlSangDoan(html)).toEqual(['Ngày 1 Sài Gòn', '• Vé máy bay', '• Khách sạn & ăn sáng']);
  });

  it('returns empty for non-string HTML and decodes numeric entities', () => {
    expect(htmlSangDoan(null)).toEqual([]);
    expect(htmlSangDoan('T&#7889;i &#x110;&#224;')).toEqual(['Tối Đà']);
  });

  it('only keeps https images', () => {
    expect(previewTour({ id: 5, name: 'A', image: 'javascript:alert(1)' }).image).toBe('');
    expect(previewTour({ id: 5, name: 'A', image: 'http://x/a.png' }).image).toBe('');
    expect(previewTour({ id: 5, name: 'A', image: 'https://x/a.png' })).toMatchObject({ key: '5', image: 'https://x/a.png' });
  });

  it('merges the top-level departure with tour_days, drops unavailable and sorts by date', () => {
    const detail = previewTourDetail({
      id: 'k', name: 'Tour', code: 'B', departure_date: '2027-02-01', price: 200, is_available: true,
      tour_days: [
        { code: 'A', departure_date: '2027-01-01', price: 100 },
        { code: 'B', departure_date: '2027-02-01', price: 200 },
        { code: 'C', departure_date: '2027-03-01', price: 300, is_available: false },
      ],
      plans: [{ day: 'Ngày 1', title: '<b>Đi</b>', eats: ['Sáng', 'Trưa'], content: '<p>Tham quan</p>' }],
    });
    expect(detail.departures.map((d) => d.code)).toEqual(['A', 'B']);
    expect(detail.plans[0]).toEqual({ day: 'Ngày 1', title: 'Đi', meals: 'Sáng, Trưa', content: ['Tham quan'] });
  });

  it('normalizes category names like the Mobile app', () => {
    expect(chuanTenDanhMuc('  TOUR MÙA THU -  ĐÔNG ')).toBe('tour mua thu - dong');
  });
});
