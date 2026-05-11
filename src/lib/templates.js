// Checklist templates — เนื้อหาทั้งหมดของแต่ละ section
// แก้ตรงนี้เพื่อปรับ checklist (ไม่ต้องแก้ component)

export const CHECKLIST_TEMPLATES = {
  daily: {
    id: 'daily',
    num: '01',
    label: 'Daily',
    title: 'Daily operations checklist',
    subtitle: 'งานประจำวันสำหรับทีมดูแลร้าน Shopee',
    instanceLabel: 'date',
    groups: [
      {
        name: 'Morning · 08:30 – 12:00',
        tasks: [
          'เช็คยอดขายเมื่อวาน เทียบเป้า เทียบ Day-over-Day',
          'ดู ROAS Shopee Ads เมื่อวาน — kill ad ที่ ROAS ต่ำกว่า 2.0',
          'เช็ค shop rating และ new review (response ภายใน 12 ชม.)',
          'เช็ค chat ลูกค้าค้าง — รักษา response rate ≥ 90%',
          'เช็ค stock ใกล้หมด — แจ้งฝ่าย stock เพื่อ reorder',
          'เช็คคำสั่งซื้อรอจัดส่ง — ไม่ให้เกิน SLA',
        ],
      },
      {
        name: 'Afternoon · 13:00 – 17:30',
        tasks: [
          'ติดตาม flash sale และ shocking sale ที่กำลังรัน',
          'ปรับ bidding ของ Shopee Ads (keyword & discovery)',
          'เช็คคู่แข่ง — ราคา อันดับ search promotion',
          'ตอบ chat และ complaint ของลูกค้า',
          'สรุปยอดวัน และส่งรายงานในช่องทางทีม',
          'วางแผนสินค้าโฟกัสสำหรับพรุ่งนี้',
          'เช็คคำสั่งซื้อที่ต้องส่งวันถัดไป',
        ],
      },
    ],
    summary: [
      'Revenue (THB)',
      'Orders',
      'ROAS Shopee Ads',
      'Ad Spend (THB)',
      'Issues identified',
      'Actions for tomorrow',
    ],
  },

  weekly: {
    id: 'weekly',
    num: '02',
    label: 'Weekly',
    title: 'Weekly operations checklist',
    subtitle: 'งานรายสัปดาห์ — performance review, optimization, planning',
    instanceLabel: 'week',
    groups: [
      {
        name: 'Performance review',
        tasks: [
          'ทำรายงานยอดขายสัปดาห์ที่แล้ว แยกตาม SKU',
          'วิเคราะห์ Top 10 SKU vs Bottom 10 — หาสาเหตุ',
          'วิเคราะห์ conversion rate per product page',
          'เทียบ ROAS Shopee Ads สัปดาห์นี้กับสัปดาห์ก่อน',
        ],
      },
      {
        name: 'Optimization',
        tasks: [
          'อัปเดต keyword ของ Top 20 SKU',
          'อัปเดตรูป cover และรูปสินค้าที่ conversion ต่ำ',
          'ปรับ Shopee Ads bidding ตาม performance',
          'ทดสอบ A/B รูปหรือชื่อสินค้า 1–2 SKU',
        ],
      },
      {
        name: 'Campaign planning',
        tasks: [
          'เช็ค campaign ในสัปดาห์หน้า (Payday, Mid-Month)',
          'ลงสมัคร campaign ที่เกี่ยวข้องผ่าน Seller Center',
          'เตรียมสินค้าและส่วนลดสำหรับ campaign',
        ],
      },
      {
        name: 'Stock & operations',
        tasks: [
          'ตรวจสอบ stock level ทุก SKU — แจ้ง reorder',
          'ดูสินค้าค้างนาน — วางแผน clearance promotion',
          'เช็ค logistic performance — late shipment, return rate',
        ],
      },
      {
        name: 'Competitor & market intelligence',
        tasks: [
          'ส่อง Top 5 ตัวแทนคู่แข่ง — ราคา promo ranking',
          'บันทึกราคาที่ตัดต่ำกว่า MAP — รายงานบริษัทแม่',
          'ดูเทรนด์ search ใน Shopee — คำใหม่ที่ควรทำ',
        ],
      },
    ],
    summary: [
      'Total revenue (THB)',
      'WoW growth (%)',
      'Average ROAS',
      'Current shop rating',
      'Highlight',
      'Lowlight / issues',
      'Priorities for next week',
    ],
  },

  monthly: {
    id: 'monthly',
    num: '03',
    label: 'Monthly',
    title: 'Monthly operations checklist',
    subtitle: 'งานรายเดือน — รายงาน, audit, planning',
    instanceLabel: 'month',
    groups: [
      {
        name: 'Reporting',
        tasks: [
          'รายงานยอดขายรวม แยก SKU แยก source',
          'รายงาน margin per SKU หลังหัก platform fee',
          'รายงาน ad spend และ ROAS เทียบเป้า',
          'รายงาน shop rating และ review ที่น่าสนใจ',
          'รายงานสรุป highlight และ lowlight ของเดือน',
        ],
      },
      {
        name: 'Audit · high priority',
        tasks: [
          'Audit store voucher ทุกตัว — ROI vs cost',
          'Audit free shipping subsidy — ยอดเพิ่ม vs cost',
          'Audit affiliate commission — creator performance',
          'Audit สินค้า margin ติดลบ — หาสาเหตุ',
          'Audit campaign fee — คุ้มกับการเข้าร่วมหรือไม่',
        ],
      },
      {
        name: 'Planning — next month',
        tasks: [
          'วาง promotion calendar เดือนหน้า',
          'ตั้งเป้ายอดขายและ KPI',
          'วางงบ Shopee Ads',
          'เลือกสินค้า hero ของเดือน',
          'เตรียม campaign สำคัญที่จะมา',
        ],
      },
      {
        name: 'Relationship management',
        tasks: [
          'นัดประชุมกับ Shopee Key Account Manager',
          'ขอข้อมูล campaign และ tools ใหม่',
          'เช็คสิทธิประโยชน์ของ shop tier ปัจจุบัน',
        ],
      },
    ],
    summary: [],
  },

  campaign: {
    id: 'campaign',
    num: '04',
    label: 'Campaign',
    title: 'Campaign playbook',
    subtitle: 'เช็คลิสต์สำหรับ big campaign — 10.10, 11.11, 12.12, Mega Sale',
    instanceLabel: 'campaign',
    groups: [
      {
        name: '4 weeks before campaign',
        tasks: [
          'เลือกสินค้าที่จะเข้า campaign',
          'คำนวณ margin หลังหักส่วนลด — ต้องไม่ติดลบ',
          'ขอ slot Flash Sale และ Shocking Sale ล่วงหน้า',
          'นัดคุย Shopee KAM เพื่อขอสิทธิพิเศษ',
        ],
      },
      {
        name: '2 weeks before campaign',
        tasks: [
          'เตรียม stock เพิ่มเป็น 2–3 เท่าของปกติ',
          'เตรียม creative banner หน้าร้าน',
          'ตั้งงบ Shopee Ads เพิ่ม',
          'บรีฟทีม content ทำคอนเทนต์โปรโมต',
          'แจ้ง affiliate และ creator ให้รีวิวล่วงหน้า',
        ],
      },
      {
        name: '1 week before campaign',
        tasks: [
          'ทดสอบหน้าร้านและ flash sale slot',
          'เตรียมทีม customer service เพิ่ม',
          'เตรียมทีม packing รับ order ที่เพิ่มขึ้น',
          'เตรียม voucher store และ free shipping',
          'ตรวจสอบ pricing ทุก SKU',
        ],
      },
      {
        name: 'Campaign day',
        tasks: [
          'Monitor real-time ทุก 1–2 ชั่วโมง',
          'ปรับ ad budget ทันทีถ้า ROAS ดี',
          'Top up flash sale ถ้าของหมด',
          'ตอบ chat ลูกค้าให้เร็วที่สุด',
          'ประสานทีม packing ถ้าออเดอร์ทะลัก',
        ],
      },
      {
        name: 'Post-campaign · within 3 days',
        tasks: [
          'ทำ post-campaign report',
          'เปรียบเทียบกับ campaign ครั้งก่อน',
          'วิเคราะห์ ROI ของแต่ละ SKU',
          'บันทึก lessons learned',
          'ขอบคุณทีมและ KAM',
        ],
      },
    ],
    summary: [],
  },
};

export const KPI_LIST = [
  { label: 'Marketplace revenue growth', target: '+5–10% MoM', key: 'kpi_growth' },
  { label: 'Net margin Shopee', target: '≥ 12%', key: 'kpi_margin' },
  { label: 'Platform fee ratio', target: '≤ 19%', key: 'kpi_fee' },
  { label: 'Shop rating', target: '≥ 4.8', key: 'kpi_rating' },
  { label: 'Stock-out rate', target: '< 5%', key: 'kpi_stockout' },
  { label: 'Chat response rate', target: '≥ 90%', key: 'kpi_chat' },
  { label: 'Average ROAS', target: '≥ 8.0x', key: 'kpi_roas' },
];

export const DECISION_RULES = [
  { trigger: 'Shopee Ads ROAS < 2.0', action: 'Kill ad ภายใน 48 ชั่วโมง', priority: 'high' },
  { trigger: 'Shopee Ads ROAS > 4.0', action: 'Scale งบเพิ่ม 30%', priority: 'high' },
  { trigger: 'Stock เหลือ < 7 วัน', action: 'หยุด ad และ reorder ทันที', priority: 'critical' },
  { trigger: 'Shop rating < 4.7', action: 'Emergency review session', priority: 'critical' },
  { trigger: 'คู่แข่งตัดราคา > 10%', action: 'รายงานบริษัทแม่ทันที', priority: 'critical' },
  { trigger: 'Voucher ROI < 50%', action: 'Discontinue หรือลดงบ', priority: 'medium' },
  { trigger: 'สินค้า margin < 5%', action: 'ตรวจสอบและปรับราคา', priority: 'high' },
  { trigger: 'Customer complaint > 3/วัน', action: 'หาสาเหตุและแก้ภายใน 24 ชม.', priority: 'high' },
];
