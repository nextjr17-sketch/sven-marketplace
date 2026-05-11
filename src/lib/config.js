// ====== APP CONFIG ======
// แก้ตรงนี้เพื่อปรับ behavior ของแอปทั้งหมด

// Workspace ID - ทุกคนใช้ workspace เดียวกัน
// ในอนาคตถ้าจะแยกหลายบริษัท เปลี่ยนตรงนี้
export const WORKSPACE_ID = 'sven-default';

// Workspace password - กั้นคนนอก
// ตั้งค่าเป็น '' (empty string) เพื่อปิด password ทั้งหมด (ทุกคนเข้าได้เลย)
// แนะนำให้ตั้งและบอกในไลน์ทีม
export const WORKSPACE_PASSWORD = 'sven2026';

// Default member list - หัวหน้าแก้ตรงนี้ก็ได้ หรือไป add เพิ่มในหน้า Members
// id ห้ามมีช่องว่าง / ภาษาไทย ใช้ภาษาอังกฤษเท่านั้น
export const DEFAULT_MEMBERS = [
  { id: 'pong', name: 'PONG', role: 'manager', color: '#1A2332' },
  { id: 'jin', name: 'JIN', role: 'manager', color: '#0F4C75' },
  { id: 'jane', name: 'JANE', role: 'member', color: '#2D7D46' },
  { id: 'jejee', name: 'JEJEE', role: 'member', color: '#B8860B' },
  { id: 'pat', name: 'PAT', role: 'member', color: '#A23E3E' },
  { id: 'mind', name: 'MIND', role: 'member', color: '#5A4FCF' },
  { id: 'jei', name: 'JEI', role: 'member', color: '#C9A961' },
  { id: 'dream', name: 'DREAM', role: 'member', color: '#C2410C' },
];

// Default platforms — Manager สามารถเพิ่ม/ลบได้ในหน้า Settings
// Platform = ช่องทางขายหลัก (Shopee, TikTok, Lazada, Facebook ฯลฯ)
export const DEFAULT_PLATFORMS = [
  { id: 'shopee', name: 'Shopee', color: '#EE4D2D', icon: 'shopping-bag', order: 1 },
  { id: 'tiktok', name: 'TikTok', color: '#000000', icon: 'video', order: 2 },
  { id: 'lazada', name: 'Lazada', color: '#0F146D', icon: 'shopping-bag', order: 3 },
];

// Default stores — แต่ละ store สังกัด 1 platform
// id ห้ามมีช่องว่าง / ภาษาไทย ใช้ภาษาอังกฤษเท่านั้น
export const DEFAULT_STORES = [
  { id: 'shopee_beautybooster', platformId: 'shopee', name: 'Beautybooster', color: '#EE4D2D', active: true, order: 1 },
  { id: 'shopee_vitaboosters', platformId: 'shopee', name: 'Vitaboosters', color: '#FF6B35', active: true, order: 2 },
  { id: 'tiktok_beautybooster', platformId: 'tiktok', name: 'Beautybooster', color: '#000000', active: true, order: 1 },
  { id: 'lazada_beautybooster', platformId: 'lazada', name: 'Beautybooster', color: '#0F146D', active: true, order: 1 },
];
