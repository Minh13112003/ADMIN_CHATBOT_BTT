import { TourInterestController } from './tour-interest.controller';
import type { TourInterestService } from './tour-interest.service';

describe('TourInterestController - kỳ thống kê', () => {
  const ranking = jest.fn();
  const placeMessages = jest.fn();
  const controller = new TourInterestController({ ranking, placeMessages } as unknown as TourInterestService);

  it('tính đủ hai ngày đầu và cuối theo giờ Việt Nam', () => {
    controller.ranking({} as never, { from: '2026-12-01', to: '2026-12-07' });
    expect(ranking.mock.calls.at(-1)?.[1]).toMatchObject({
      tu: new Date('2026-11-30T17:00:00Z'), den: new Date('2026-12-07T17:00:00Z'),
    });
  });

  it('dùng cùng bộ lọc cho chi tiết địa điểm', () => {
    controller.placeMessages({} as never, { key: 'nhat ban', from: '2026-12-01', to: '2026-12-07', channel: 'WEB' });
    expect(placeMessages.mock.calls.at(-1)?.[2]).toMatchObject({
      tu: new Date('2026-11-30T17:00:00Z'), den: new Date('2026-12-07T17:00:00Z'), kenh: 'WEB',
    });
  });

  it('từ chối khoảng ngày ngược hoặc ngày không có thật', () => {
    expect(() => controller.ranking({} as never, { from: '2026-12-08', to: '2026-12-07' })).toThrow();
    expect(() => controller.ranking({} as never, { from: '2026-02-31' })).toThrow();
  });
});
