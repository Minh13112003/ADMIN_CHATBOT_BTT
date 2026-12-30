import { docNoiDungMobile } from './mobile-content';

const tour = { pay: ['Cọc 50%'], procedure: ['Tới văn phòng'], fees: ['50% tiền tour'], feeNote: '', groups: [{ title: 'Giấy tờ', items: ['CCCD'] }] };
const mau = () => ({
  company: {
    name: ' Công ty A ', brand: 'A', ceo: 'Người A', taxCode: '030', license: 'Số 1', travelLicense: '79', hq: '70 Lý Tự Trọng', hotline: '1900 6668', tel: '+84 (28) 3520-2020',
    email: 'a@b.com', website: 'https://benthanhtourist.com/', intro: ['Một', '  ', 'Hai'], stats: [], businessLines: [], associations: [], serviceLines: [],
  },
  officesVn: [{ name: 'Trụ sở', address: 'HCM', phones: [{ label: 'ĐT', number: '028 3520 2020' }] }], officesOverseas: [],
  terms: {
    updatedAt: '', showAi: true, aiNotice: '', scope: { intro: 'Mở đầu', bullets: ['a'] }, account: ['a'], tour: { domestic: tour, foreign: tour },
    voucher: { yearly: 'a', tierIntro: 'b', tierPending: false, tiers: [], purchased: ['c'], example: [] }, responsibility: ['a'],
  },
  privacy: { source: '', sections: [{ title: 'Mục', items: ['a'] }] },
  faq: { showAi: false, notice: '', categories: [{ id: 'x', title: 'Đặt tour', items: [{ q: 'Hỏi?', a: ['Đáp'] }] }] },
});
const doc = (v: unknown, xuatBan = true) => docNoiDungMobile(v, xuatBan, '2026-12-30') as ReturnType<typeof mau>;

describe('docNoiDungMobile', () => {
  it('cắt khoảng trắng, bỏ dòng trống, bỏ https và trường lạ, tự điền ngày khi xuất bản', () => {
    const v = { ...mau(), la: 1, company: { ...mau().company, la: '<script>' } };
    const r = doc(v);
    expect(r.company).toMatchObject({ name: 'Công ty A', website: 'benthanhtourist.com', intro: ['Một', 'Hai'] });
    expect(JSON.stringify(r)).not.toContain('script');
    expect(r).not.toHaveProperty('la');
    expect(r.terms.updatedAt).toBe('2026-12-30');
  });

  it('bản nháp được để trống, xuất bản thì không, và báo đúng chỗ', () => {
    const v = mau();
    v.company.ceo = '';
    expect(doc(v, false).company.ceo).toBe('');
    expect(doc(v, false).terms.updatedAt).toBe('');
    expect(() => doc(v)).toThrow('Thông tin doanh nghiệp › Tổng Giám đốc: chưa điền');
  });

  it.each([
    ['hotline', 'gọi em', 'số điện thoại'], ['hotline', '19', 'số điện thoại'], ['email', 'a@b', 'email'], ['website', 'javascript:alert(1)', 'website'],
  ] as const)('chặn %s = %s', (k, gia, loi) => {
    const v = mau();
    v.company[k] = gia;
    expect(() => doc(v)).toThrow(loi);
  });

  it('báo số thứ tự mục sai và giới hạn số mục', () => {
    const v = mau();
    v.officesVn.push({ name: '', address: 'x', phones: [] });
    expect(() => doc(v)).toThrow('Văn phòng trong nước › mục 2 › Tên: chưa điền');
    const nhieu = mau();
    nhieu.faq.categories = Array.from({ length: 16 }, (_, i) => ({ id: `${i}`, title: 'a', items: [] }));
    expect(() => doc(nhieu, false)).toThrow('tối đa 15 mục');
  });

  it('từ chối sai cấu trúc và nhóm hỏi đáp trùng mã', () => {
    expect(() => doc(null, false)).toThrow('thiếu dữ liệu');
    expect(() => doc({ ...mau(), officesVn: 'x' }, false)).toThrow('phải là danh sách');
    const v = mau();
    v.faq.categories.push(v.faq.categories[0]);
    expect(() => doc(v)).toThrow('trùng mã');
  });
});
