import { COMPANY, OFFICES_OVERSEAS, OFFICES_VN, type Office } from './noi-dung-app/companyInfo';
import { FAQ_CATEGORIES, type FaqCategory } from './noi-dung-app/faqContent';
import { PRIVACY_SECTIONS, PRIVACY_SOURCE, type PrivacySection } from './noi-dung-app/privacyContent';
import {
  TERMS_ACCOUNT, TERMS_AI_NOTICE, TERMS_RESPONSIBILITY, TERMS_SCOPE, TERMS_VOUCHER, TOUR_TERMS, type TourKind, type TourTerms,
} from './noi-dung-app/termsContent';

/**
 * Nội dung tab Tài khoản của app, admin sửa ở trang Quản trị Mobile (2026-12-30).
 * Cấu trúc khớp backend/src/common/mobile-content.ts và app Mobile constants/mobileContent.ts.
 */
export type { FaqCategory, Office, PrivacySection, TourKind, TourTerms };
export type Company = {
  name: string; brand: string; ceo: string; taxCode: string; license: string; travelLicense: string; hq: string;
  hotline: string; tel: string; email: string; website: string;
  intro: string[];
  stats: { value: string; label: string }[];
  businessLines: string[];
  associations: { code: string; name: string }[];
  serviceLines: { label: string; number: string }[];
};
export type Terms = {
  updatedAt: string;
  showAi: boolean;
  aiNotice: string;
  scope: { intro: string; bullets: string[] };
  account: string[];
  tour: Record<TourKind, TourTerms>;
  voucher: { yearly: string; tierIntro: string; tierPending: boolean; tiers: { tier: string; code: string; percent: string; perMonth: string }[]; purchased: string[]; example: string[] };
  responsibility: string[];
};
export type MobileContent = {
  company: Company;
  officesVn: Office[];
  officesOverseas: Office[];
  terms: Terms;
  privacy: { source: string; sections: PrivacySection[] };
  faq: { showAi: boolean; notice: string; categories: FaqCategory[] };
};

/** Nội dung gốc có sẵn trong app, dùng khi chưa xuất bản lần nào. */
export const NOI_DUNG_GOC: MobileContent = structuredClone({
  company: COMPANY as unknown as Company,
  officesVn: OFFICES_VN,
  officesOverseas: OFFICES_OVERSEAS,
  terms: {
    updatedAt: '',
    showAi: true,
    aiNotice: TERMS_AI_NOTICE,
    scope: TERMS_SCOPE,
    account: TERMS_ACCOUNT,
    tour: TOUR_TERMS,
    voucher: { ...TERMS_VOUCHER, tierPending: true },
    responsibility: TERMS_RESPONSIBILITY,
  },
  privacy: { source: PRIVACY_SOURCE, sections: PRIVACY_SECTIONS },
  faq: { showAi: true, notice: 'Câu hỏi và trả lời do AI soạn từ website benthanhtourist.com, đang chờ công ty duyệt.', categories: FAQ_CATEGORIES },
});

/** Mục Liên hệ ở cuối Điều khoản và Bảo mật: lấy từ thông tin doanh nghiệp để chỉ phải sửa một chỗ. */
export const dongLienHe = (c: Company) => [c.name, `Trụ sở: ${c.hq}`, `Tổng đài: ${c.hotline}`, `Điện thoại: ${c.tel}`, `Email: ${c.email}`];
