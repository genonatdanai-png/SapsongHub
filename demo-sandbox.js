/* ============================================================================
 * SAPSONG HUB — Real-Storefront Interactive Demo Sandbox (demo-sandbox.js v120)
 * - Activates ONLY when URL contains ?demo=1 (0ms overhead on real shops!)
 * - Replaces firebase.database() with a full in-memory RTDB engine seeded with
 *   rich, realistic Thai sample data + Quiet-Luxury images for ALL 11 storefronts
 * - Visitors experience the 100% REAL storefront UI (cart, modals, spin wheel,
 *   scratch card, booking slots, checkout) with ZERO writes to real Firebase
 *   and ZERO exposure of real tenant shop data!
 * ============================================================================ */
(function (global) {
  'use strict';

  if (!/[?&]demo=1(?:&|$)/.test(global.location.search)) return;
  global.__SAPSONG_DEMO_MODE__ = true;

  const SID = 'sapsong-demo';
  const NOW = Date.now();
  const TODAY = new Date().toISOString().slice(0, 10);

  // ================= 1. Curated Sample Database for All 11 Real Storefronts =================
  const DB_TREE = {
    sapsong_hub_config: {
      promptpayId: '0855750995',
      accountName: 'SAPSONG HUB (ตัวอย่าง)',
      festival: { mode: 'auto', density: 'normal' }
    },
    sapsong_hub_shops: {
      [SID]: {
        id: SID,
        name: 'ร้านตัวอย่าง SAPSONG HUB',
        planTier: 'pro',
        planKey: 'lifetime',
        expireDate: '2099-12-31',
        isSuspended: false
      }
    },

    // 1. Restaurant & Cafe (index.html)
    shops_data: {
      [SID]: {
        isStoreOpen: true,
        isDeliveryOpen: true,
        enableTables: true,
        tables: ['1', '2', '3', '4', '5'],
        paymentConfig: {
          shopName: 'บ้านอุ่นใจ คาเฟ่ & บริสโทร (ตัวอย่าง)',
          tagline: 'อาหารจานเด็ด & กาแฟคั่วสด • ทดลองสั่งได้เหมือนร้านจริง',
          shopLogo: './images/hub/food.jpg',
          promptpayId: '0855750995',
          accountName: 'บ้านอุ่นใจ (ร้านตัวอย่าง)',
          deliveryFee: 25,
          freeDeliveryMin: 300,
          enableCash: true,
          enableTransfer: true,
          contacts: [
            { channel: 'facebook', value: 'https://www.facebook.com/geno.sapsong/' },
            { channel: 'line', value: 'https://line.me/ti/p/~igenoza' }
          ]
        },
        categories: ['อาหารจานเดียว', 'พาสต้า & ของทานเล่น', 'กาแฟ & มัทฉะ', 'ขนมหวาน'],
        toppingGroups: [
          {
            id: 'tg_sweet', name: 'ระดับความหวาน', required: false, maxSelect: 1,
            options: [
              { name: 'หวานปกติ (100%)', price: 0 },
              { name: 'หวานน้อย (50%)', price: 0 },
              { name: 'ไม่หวาน (0%)', price: 0 }
            ]
          },
          {
            id: 'tg_addon', name: 'เพิ่มท็อปปิ้งพิเศษ', required: false, maxSelect: 3,
            options: [
              { name: 'ไข่ดองซีอิ๊ว', price: 25 },
              { name: 'เพิ่มชีสพาร์เมซาน', price: 30 },
              { name: 'เปลี่ยนเป็นนมโอ๊ต', price: 20 }
            ]
          }
        ],
        menus: [
          {
            id: 'm1', name: 'ข้าวผัดเนื้อวากิวกระเทียมกรอบ', category: 'อาหารจานเดียว',
            price: 185, image: './images/demo/wagyu.jpg', isRecommended: true, available: true,
            description: 'เนื้อวากิวหั่นเต๋าผัดไฟแรง หอมเนยกระเทียม เสิร์ฟคู่ซุปใส',
            toppingGroupIds: ['tg_addon']
          },
          {
            id: 'm2', name: 'พาสต้าครีมทรัฟเฟิลเบคอนกรอบ', category: 'พาสต้า & ของทานเล่น',
            price: 210, image: './images/demo/food_pasta.jpg?v=138', isRecommended: true, available: true,
            description: 'เส้นสดคลุกซอสครีมเห็ดทรัฟเฟิลเข้มข้น โรยเบคอนกรอบ',
            toppingGroupIds: ['tg_addon']
          },
          {
            id: 'm3', name: 'มัทฉะลาเต้เย็น (เกรดพิธีการ)', category: 'กาแฟ & มัทฉะ',
            price: 115, image: './images/demo/food_matcha.jpg', isRecommended: true, available: true,
            description: 'มัทฉะแท้จากอุจิ หอมเข้มละมุน เลือกระดับความหวานได้',
            toppingGroupIds: ['tg_sweet', 'tg_addon']
          },
          {
            id: 'm4', name: 'อเมริกาโน่น้ำผึ้งมะนาวสด', category: 'กาแฟ & มัทฉะ',
            price: 95, image: './images/demo/food_americano.jpg?v=142', isRecommended: false, available: true,
            description: 'เมล็ดคั่วกลางผสมน้ำผึ้งป่าและมะนาวคั้นสด',
            toppingGroupIds: ['tg_sweet']
          },
          {
            id: 'm5', name: 'ข้าวหน้าแซลมอนย่างซีอิ๊วญี่ปุ่น', category: 'อาหารจานเดียว',
            price: 225, image: './images/demo/food_salmon.jpg', isRecommended: false, available: true,
            description: 'แซลมอนนอร์เวย์ย่างหนังกรอบ ราดซอสเทอริยากิโฮมเมด',
            toppingGroupIds: ['tg_addon']
          },
          {
            id: 'm6', name: 'ครอฟเฟิลคาราเมลเนยสด', category: 'ขนมหวาน',
            price: 120, image: './images/demo/food_croffle.jpg', isRecommended: false, available: true,
            description: 'อบกรอบนอกนุ่มใน ราดซอสคาราเมลโฮมเมด'
          }
        ],
        coupons: {
          DEMO20: { code: 'DEMO20', type: 'fixed', value: 20, minSpend: 150, active: true, label: 'ลด 20฿ เมื่อสั่งครบ 150฿' }
        },
        orders: {}
      }
    },

    // 2. Dim Sum (dimsum.html)
    dimsums_data: {
      [SID]: {
        config: {
          shopName: 'หอติ่มซำจักรพรรดิ (ตัวอย่าง)',
          shopLogo: './images/hub/dimsum.jpg',
          promptpayId: '0855750995',
          accountName: 'หอติ่มซำ (ร้านตัวอย่าง)',
          promoEnabled: true, promoBuy: 10, promoFree: 1,
          tables: ['1', '2', '3', '4', '5']
        },
        menus: {
          d1: { name: 'ฮะเก๋ากุ้งสดเต็มคำ', price: 55, station: 'dimsum', isDimsumBasket: true, image: './images/demo/dimsum_1.jpg', desc: 'แป้งบางใส กุ้งสดเด้ง 3 ชิ้น/เข่ง' },
          d2: { name: 'ขนมจีบหมูกุ้งไข่กุ้ง', price: 45, station: 'dimsum', isDimsumBasket: true, image: './images/demo/dimsum_2.jpg', desc: 'นึ่งร้อนสดใหม่ทุกเข่ง' },
          d3: { name: 'ซาลาเปาลาวาไข่เค็ม', price: 50, station: 'dimsum', isDimsumBasket: true, image: './images/demo/dimsum_3.jpg', desc: 'ไส้เยิ้มหอมมัน 2 ลูก/เข่ง' },
          d4: { name: 'ฟองเต้าหู้ห่อกุ้งทอดกรอบ', price: 65, station: 'fried', isDimsumBasket: true, image: './images/demo/dimsum_4.jpg', desc: 'ทอดกรอบสีทอง เสิร์ฟคู่น้ำจิ้มบ๊วย' },
          d5: { name: 'ปอเปี๊ยะเป็ดย่างกรอบ', price: 60, station: 'fried', isDimsumBasket: true, image: './images/demo/dimsum_5.jpg', desc: 'ไส้เป็ดย่างหอมเครื่องเทศ' },
          d6: { name: 'ชามะลิร้อน (กาใหญ่)', price: 75, station: 'drink', isDimsumBasket: false, image: './images/demo/dimsum_6.jpg', desc: 'หอมกลิ่นดอกมะลิ ชงสดทุกกา' }
        },
        orders: {},
        calls: {}
      }
    },

    // 3. Egg Farm (egg.html)
    eggs_data: {
      [SID]: {
        config: {
          farmName: 'ฟาร์มไข่สดออร์แกนิก (ตัวอย่าง)',
          shopName: 'ฟาร์มไข่สดออร์แกนิก (ตัวอย่าง)',
          shopLogo: './images/hub/egg.jpg',
          eggsPerTray: 30,
          promptpayId: '0855750995',
          accountName: 'ฟาร์มไข่ตัวอย่าง',
          deliveryFee: 30,
          freeDeliveryTrays: 5
        },
        grades: {
          g0: { id: 'g0', name: 'ไข่ไก่สด เบอร์ 0 (จัมโบ้)', color: '#d97706', retailTray: 145, wholesaleTray: 135, wholesaleMinTrays: 5, retailEgg: 5.5, packPrice: 52, stockEggs: 1800, active: true, sortOrder: 1 },
          g1: { id: 'g1', name: 'ไข่ไก่สด เบอร์ 1 (ใหญ่)', color: '#f59e0b', retailTray: 132, wholesaleTray: 124, wholesaleMinTrays: 5, retailEgg: 5.0, packPrice: 48, stockEggs: 2400, active: true, sortOrder: 2 },
          g2: { id: 'g2', name: 'ไข่ไก่สด เบอร์ 2 (กลาง)', color: '#eab308', retailTray: 122, wholesaleTray: 115, wholesaleMinTrays: 5, retailEgg: 4.5, packPrice: 44, stockEggs: 2100, active: true, sortOrder: 3 },
          g3: { id: 'g3', name: 'ไข่ไก่สด เบอร์ 3 (เล็ก)', color: '#84cc16', retailTray: 112, wholesaleTray: 105, wholesaleMinTrays: 5, retailEgg: 4.0, packPrice: 40, stockEggs: 1500, active: true, sortOrder: 4 },
          twin: { id: 'twin', name: 'ไข่แฝดคัดพิเศษ', color: '#ea580c', retailTray: 165, wholesaleTray: 155, wholesaleMinTrays: 3, retailEgg: 6.5, packPrice: 60, stockEggs: 450, active: true, sortOrder: 5 }
        },
        lots: {
          lot1: { gradeId: 'g0', receivedDate: TODAY, remainingEggs: 1800 },
          lot2: { gradeId: 'g1', receivedDate: TODAY, remainingEggs: 2400 }
        },
        customers: {},
        orders: {}
      }
    },

    // 4. Franchise B2B (franchise.html)
    franchises_data: {
      [SID]: {
        config: {
          shopName: 'คลังกลางแฟรนไชส์ SAPSONG (ตัวอย่าง)',
          shopLogo: './images/hub/franchise.jpg',
          promptpayId: '0855750995',
          accountName: 'คลังกลางตัวอย่าง B2B',
          minOrderAmount: 500,
          shippingFee: 100,
          freeShippingMin: 3000
        },
        categories: {
          c1: { name: 'วัตถุดิบหลัก' },
          c2: { name: 'บรรจุภัณฑ์แบรนด์' },
          c3: { name: 'ซอส & ผงปรุงรส' }
        },
        products: {
          p1: { name: 'ซอสสูตรลับแบรนด์ (แกลลอน 5 ลิตร)', sku: 'FRN-001', category: 'ซอส & ผงปรุงรส', price: 690, unit: 'แกลลอน', moq: 1, stock: 85, minStock: 10, packNote: 'ผลิตสดใหม่ เก็บได้ 6 เดือน', image: './images/demo/frn_1.jpg', active: true },
          p2: { name: 'ผงชาพรีเมียมยกแพ็ก (10 ถุง)', sku: 'FRN-002', category: 'วัตถุดิบหลัก', price: 1250, unit: 'แพ็ก', moq: 1, stock: 42, minStock: 5, packNote: 'ซีลสุญญากาศ คงกลิ่นหอม', image: './images/demo/frn_2.jpg', active: true },
          p3: { name: 'แก้วพิมพ์โลโก้ 16 ออนซ์ (ยกลัง 1,000 ใบ)', sku: 'FRN-003', category: 'บรรจุภัณฑ์แบรนด์', price: 1490, unit: 'ลัง', moq: 1, stock: 30, minStock: 5, packNote: 'พร้อมฝาเรียบอย่างดี', image: './images/demo/frn_3.jpg', active: true },
          p4: { name: 'ถุงหิ้วพิมพ์แบรนด์ (แพ็ก 5 กก.)', sku: 'FRN-004', category: 'บรรจุภัณฑ์แบรนด์', price: 420, unit: 'แพ็ก', moq: 2, stock: 120, minStock: 15, packNote: 'หนาเหนียว รับน้ำหนักดี', image: './images/demo/frn_4.jpg', active: true }
        },
        branches: {},
        orders: {}
      }
    },

    // 5. Retail (retail.html)
    retails_data: {
      [SID]: {
        config: {
          shopName: 'มินิมาร์ท & ของใช้คัดสรร (ตัวอย่าง)',
          shopLogo: './images/hub/retail.jpg',
          address: 'ส่งด่วนในพื้นที่ • เปิดทุกวัน 07:00–22:00',
          promptpayId: '0855750995',
          accountName: 'มินิมาร์ทตัวอย่าง',
          deliveryFee: 20,
          freeDeliveryMin: 250
        },
        products: {
          r1: { name: 'น้ำดื่มแร่ธรรมชาติ (แพ็ก 12 ขวด)', category: 'เครื่องดื่ม', price: 120, stock: 48, barcode: '8850001001', image: './images/demo/ret_1.jpg' },
          r2: { name: 'ข้าวหอมมะลิอินทรีย์ 5 กก.', category: 'ของแห้ง & อาหาร', price: 245, stock: 24, barcode: '8850001002', image: './images/demo/ret_2.jpg' },
          r3: { name: 'สบู่เหลวกลิ่นธรรมชาติ 500 มล.', category: 'ของใช้ในบ้าน', price: 165, stock: 35, barcode: '8850001003', image: './images/demo/ret_3.jpg' },
          r4: { name: 'กาแฟดริปคั่วกลาง (กล่อง 10 ซอง)', category: 'เครื่องดื่ม', price: 190, stock: 22, barcode: '8850001004', image: './images/demo/ret_4.jpg' },
          r5: { name: 'ทิชชู่ไร้ฝุ่นแพ็กประหยัด (6 ห่อ)', category: 'ของใช้ในบ้าน', price: 135, stock: 60, barcode: '8850001005', image: './images/demo/ret_5.jpg' },
          r6: { name: 'น้ำมันรำข้าว 100% (1 ลิตร)', category: 'ของแห้ง & อาหาร', price: 79, stock: 40, barcode: '8850001006', image: './images/demo/ret_6.jpg' }
        },
        onlineOrders: {}
      }
    },

    // 6. Pharmacy (pharmacy.html)
    pharmacys_data: {
      [SID]: {
        config: {
          shopName: 'ร้านยาและเวชภัณฑ์ใกล้บ้าน (ตัวอย่าง)',
          shopLogo: './images/hub/pharmacy.jpg',
          address: 'ให้คำปรึกษาโดยเภสัชกร • ส่งด่วนถึงบ้าน',
          promptpayId: '0855750995',
          accountName: 'ร้านยาตัวอย่าง',
          deliveryFee: 25
        },
        products: {
          ph1: { name: 'วิตามินซี 1000 มก. (30 เม็ด)', category: 'วิตามิน & อาหารเสริม', price: 195, stock: 50, image: './images/demo/ph_1.jpg' },
          ph2: { name: 'เจลแอลกอฮอล์ล้างมือ 75% (250 มล.)', category: 'เวชภัณฑ์', price: 89, stock: 80, image: './images/demo/ph_2.jpg' },
          ph3: { name: 'ชุดทำแผลและพลาสเตอร์กันน้ำ', category: 'เวชภัณฑ์', price: 110, stock: 45, image: './images/demo/ph_3.jpg' },
          ph4: { name: 'น้ำเกลือล้างจมูกสูตรอ่อนโยน 500 มล.', category: 'ดูแลสุขภาพ', price: 65, stock: 70, image: './images/demo/ph_4.jpg' },
          ph5: { name: 'หน้ากากอนามัยทางการแพทย์ (50 ชิ้น)', category: 'เวชภัณฑ์', price: 95, stock: 90, image: './images/demo/ph_5.jpg' },
          ph6: { name: 'ยาหม่องสมุนไพรสูตรเย็น', category: 'ยาสามัญประจำบ้าน', price: 75, stock: 60, image: './images/demo/ph_6.jpg' }
        },
        onlineOrders: {}
      }
    },

    // 7. Sports Court (court.html)
    courts_data: {
      [SID]: {
        config: {
          shopName: 'สนามแบดมินตัน อารีน่า (ตัวอย่าง)',
          shopLogo: './images/hub/court.jpg',
          openHour: 9, closeHour: 23,
          promptpayId: '0855750995',
          accountName: 'สนามแบดตัวอย่าง'
        },
        courts: [
          { id: 'c1', name: 'คอร์ท 1 (พื้นยางมาตรฐาน)', price: 200, pricePerHour: 200, peakPrice: 240, status: 'open', active: true, image: './images/demo/court_1.jpg' },
          { id: 'c2', name: 'คอร์ท 2 (พื้นยางมาตรฐาน)', price: 200, pricePerHour: 200, peakPrice: 240, status: 'open', active: true, image: './images/demo/court_2.jpg' },
          { id: 'c3', name: 'คอร์ท 3 VIP (โซนแอร์)', price: 280, pricePerHour: 280, peakPrice: 320, status: 'open', active: true, image: './images/demo/court_3.jpg' }
        ],
        addons: [
          { id: 'a1', name: 'เช่าไม้แบดมินตัน (1 ไม้)', price: 60 },
          { id: 'a2', name: 'ลูกแบดขนเป็ด (หลอด 12 ลูก)', price: 580 },
          { id: 'a3', name: 'น้ำเกลือแร่เย็น', price: 25 }
        ],
        coupons: {},
        openMatches: {
          om1: {
            title: 'ก๊วนตีสนุกมือกลาง–มือใหม่', date: TODAY, timeSlot: '19:00–21:00',
            courtName: 'คอร์ท 1', maxPlayers: 6, hostName: 'พี่ต้น', costPerPerson: 90,
            joined: { j1: { name: 'พี่ต้น' }, j2: { name: 'คุณมายด์' }, j3: { name: 'คุณบาส' } }
          }
        },
        bookings: {}
      }
    },

    // 8. Bespoke Tailor (tailor.html)
    tailors_data: {
      [SID]: {
        config: {
          shopName: 'ห้องเสื้อตัดสูท & เช่าชุด (ตัวอย่าง)',
          shopLogo: './images/hub/tailor.jpg',
          promptpayId: '0855750995',
          accountName: 'ห้องเสื้อตัวอย่าง'
        },
        catalog: [
          { id: 't1', name: 'สูทลินินสั่งตัด (Bespoke Linen Suit)', category: 'ตัดสูท', price: 4900, leadDays: 10, image: './images/demo/tailor_1.jpg', description: 'ตัดเย็บเฉพาะบุคคล ทรงสวยระบายอากาศดี เหมาะกับอากาศเมืองไทย' },
          { id: 't2', name: 'เชิ้ตผ้าฝ้ายอียิปต์เข้ารูป', category: 'เสื้อเชิ้ต', price: 1450, leadDays: 7, image: './images/demo/tailor_2.jpg', description: 'เนื้อผ้านุ่มเรียบหรู ใส่สบายทั้งวัน' },
          { id: 't3', name: 'ชุดราตรีผ้าไหมอิตาลี (สั่งตัด/เช่า)', category: 'ชุดออกงาน', price: 3200, leadDays: 12, image: './images/demo/tailor_3.jpg', description: 'ออกแบบปรับทรงตามสัดส่วนจริงของลูกค้า' }
        ],
        fabrics: [
          { id: 'f1', name: 'ลินินเบลเยียม (สีครีม)', extraPrice: 0 },
          { id: 'f2', name: 'วูลอิตาลี (สีเขียวมะกอก)', extraPrice: 600 },
          { id: 'f3', name: 'ผ้าไหมซาติน (สีแชมเปญ)', extraPrice: 800 }
        ],
        orders: {}
      }
    },

    // 9. Lottery (lotto.html)
    lottos_data: {
      [SID]: {
        config: {
          shopName: 'แผงสลากนำโชคออนไลน์ (ตัวอย่าง)',
          shopLogo: './images/hub/lotto.jpg',
          drawDate: 'งวดตัวอย่าง 1/16',
          promptpayId: '0855750995',
          accountName: 'แผงสลากตัวอย่าง'
        },
        tickets: {
          tk1: { number: '889124', sets: 2, price: 200, status: 'available' },
          tk2: { number: '456789', sets: 1, price: 100, status: 'available' },
          tk3: { number: '192837', sets: 5, price: 500, status: 'available' },
          tk4: { number: '774528', sets: 2, price: 200, status: 'available' },
          tk5: { number: '305916', sets: 1, price: 100, status: 'available' },
          tk6: { number: '641299', sets: 2, price: 200, status: 'available' }
        },
        results: {},
        orders: {}
      }
    },

    // 10. Online Course (course.html)
    courses_data: {
      [SID]: {
        config: {
          shopName: 'อะคาเดมีคอร์สเรียนออนไลน์ (ตัวอย่าง)',
          shopLogo: './images/hub/course.jpg',
          promptpayId: '0855750995',
          accountName: 'อะคาเดมีตัวอย่าง'
        },
        courses: [
          {
            id: 'crs1', title: 'สร้างแบรนด์ร้านค้า & ยิงแอดให้ปัง', category: 'การตลาด',
            price: 1990, coverImage: './images/demo/course_1.jpg', image: './images/demo/course_1.jpg',
            instructor: 'ทีมผู้สอน SAPSONG', description: 'ปูพื้นฐานการสร้างแบรนด์และยิงโฆษณาให้ได้ยอดขายจริง',
            modules: [
              { title: 'บทที่ 1: วางตำแหน่งร้านให้แตกต่าง', duration: '18 นาที' },
              { title: 'บทที่ 2: ถ่ายภาพสินค้าด้วยมือถือให้ดูแพง', duration: '24 นาที' }
            ]
          },
          {
            id: 'crs2', title: 'บริหารต้นทุน & ตั้งราคาขายให้มีกำไร', category: 'การเงินร้านค้า',
            price: 1490, coverImage: './images/demo/course_2.jpg', image: './images/demo/course_2.jpg',
            instructor: 'ทีมผู้สอน SAPSONG', description: 'สอนคำนวณสูตรอาหาร ต้นทุนแฝง และตั้งราคาขายอย่างมืออาชีพ',
            modules: [
              { title: 'บทที่ 1: โครงสร้างต้นทุนอาหารและสินค้า', duration: '20 นาที' },
              { title: 'บทที่ 2: ตั้งราคาขาย 3 ระดับ', duration: '16 นาที' }
            ]
          },
          {
            id: 'crs3', title: 'เวิร์กชอปเปิดร้านออนไลน์ฟรี (บทเรียนตัวอย่าง)', category: 'เริ่มต้นฟรี',
            price: 0, coverImage: './images/demo/course_3.jpg', image: './images/demo/course_3.jpg',
            instructor: 'ทีมผู้สอน SAPSONG', description: 'คอร์สฟรีสำหรับทดลองเปิดดูระบบห้องเรียนออนไลน์ได้ทันที',
            modules: [
              { title: 'บทที่ 1: เตรียมความพร้อมก่อนเปิดร้าน', duration: '10 นาที' }
            ]
          }
        ],
        bundles: [
          { id: 'b1', title: 'แพ็กเกจเหมา 2 คอร์สเจ้าของร้านมือโปร', courseIds: ['crs1', 'crs2'], price: 2790, active: true }
        ],
        coupons: {},
        orders: {}
      }
    },

    // 11. Dormitory (dorm.html)
    dorms_data: {
      [SID]: {
        config: {
          dormName: 'เดอะ ลินิน เรสซิเดนซ์ (ตัวอย่าง)',
          shopName: 'เดอะ ลินิน เรสซิเดนซ์ (ตัวอย่าง)',
          shopLogo: './images/hub/dorm.jpg',
          promptpayId: '0855750995',
          accountName: 'เดอะ ลินิน (หอพักตัวอย่าง)',
          waterRate: 18,
          electricRate: 7,
          requireRoomPin: false
        },
        announcements: [
          { icon: '📢', title: 'แจ้งเปิดระบบชำระค่าเช่าออนไลน์ผ่านพร้อมเพย์', date: TODAY, detail: 'ผู้เช่าสามารถเลือกเลขห้อง 101 หรือ 102 เพื่อดูบิลและทดลองแนบสลิปได้เลยครับ' }
        ],
        rooms: [
          { roomNo: '101', tenantName: 'คุณกิตติ (ตัวอย่าง)', rentPrice: 5200, status: 'occupied' },
          { roomNo: '102', tenantName: 'คุณณิชา (ตัวอย่าง)', rentPrice: 5500, status: 'occupied' },
          { roomNo: '201', tenantName: '', rentPrice: 5200, status: 'vacant' }
        ],
        bills: {
          bill1: {
            roomNo: '101', month: '2026-12', rent: 5200,
            waterPrev: 120, waterCurr: 128, waterUnits: 8, waterAmount: 144,
            elecPrev: 450, elecCurr: 522, elecUnits: 72, elecAmount: 504,
            totalAmount: 5848, status: 'unpaid', createdAt: NOW - 86400000
          },
          bill2: {
            roomNo: '102', month: '2026-12', rent: 5500,
            waterPrev: 80, waterCurr: 86, waterUnits: 6, waterAmount: 108,
            elecPrev: 310, elecCurr: 370, elecUnits: 60, elecAmount: 420,
            totalAmount: 6028, status: 'paid', createdAt: NOW - 172800000
          }
        },
        repairs: {}
      }
    },

    // 12. Salon & Beauty Clinic (salon.html)
    salons_data: {
      [SID]: {
        config: {
          shopName: 'ลูน่า ซาลอน & บิวตี้คลินิก (ตัวอย่าง)',
          tagline: 'ตัดผม ทำสี ทำเล็บเจล และทรีตเมนต์ผิว • จองคิวเลือกช่างได้ทันที',
          shopLogo: './images/hub/salon.jpg',
          promptpayId: '0855750995',
          accountName: 'ลูน่า ซาลอน (ร้านตัวอย่าง)'
        },
        staff: {
          st1: { id: 'st1', name: 'ช่างเมย์ (Master Stylist)', role: 'ทำสีบาลายาจ & ดัดดิจิทัล', avatar: '👩‍🎨' },
          st2: { id: 'st2', name: 'ช่างฟ้า (Nail Artist)', role: 'เล็บเจล & ต่อขนตา', avatar: '💅' },
          st3: { id: 'st3', name: 'คุณหมอน้ำ (Aesthetic)', role: 'เลเซอร์หน้าใส & ทรีตเมนต์', avatar: '👩‍⚕️' }
        },
        services: {
          sv1: { id: 'sv1', name: 'ตัดผมดีไซน์ + สระไดร์พรีเมียม', category: 'ทำผม', price: 590, deposit: 100, durationMin: 60, image: './images/demo/salon_1.jpg', description: 'วิเคราะห์รูปหน้าพร้อมบำรุงทรีตเมนต์เคราตินสูตรอ่อนโยน' },
          sv2: { id: 'sv2', name: 'ทำสีผมแฟชั่นออร์แกนิก + บำรุง Olaplex', category: 'ทำผม', price: 2490, deposit: 300, durationMin: 120, image: './images/demo/salon_2.jpg', description: 'สีชัดติดทน ไม่แสบหนังศีรษะ พร้อมทรีตเมนต์เชื่อมแกนผม' },
          sv3: { id: 'sv3', name: 'ทาสีเจลพรีเมียม + ตัดหนังสปามือ', category: 'ทำเล็บ', price: 650, deposit: 100, durationMin: 60, image: './images/demo/salon_3.jpg', description: 'สีเจลนำเข้าจากญี่ปุ่น เงาสวยทนนาน 3-4 สัปดาห์' },
          sv4: { id: 'sv4', name: 'คอร์สเลเซอร์หน้าใส + มาสก์ทองคำ (1 ครั้ง)', category: 'คลินิกผิว', price: 1590, deposit: 200, durationMin: 45, image: './images/demo/salon_4.jpg', description: 'ลดรอยแดง รอยดำ กระชับรูขุมขน เห็นผลตั้งแต่ครั้งแรก' }
        },
        bookings: {
          bk1: { refCode: 'SL8801', serviceName: 'ตัดผมดีไซน์ + สระไดร์พรีเมียม', staffName: 'ช่างเมย์ (Master Stylist)', date: TODAY, time: '11:00', customerName: 'คุณพลอย (ตัวอย่าง)', customerPhone: '0891112233', price: 590, deposit: 100, status: 'confirmed', createdAt: NOW - 3600000 }
        },
        courses: {
          cr1: { customerName: 'คุณพลอย (ตัวอย่าง)', customerPhone: '0891112233', courseName: 'คอร์สเลเซอร์หน้าใส 5 ครั้ง', totalSessions: 5, remainingSessions: 3, createdAt: NOW - 864000000 }
        }
      }
    },

    // 13. Laundry & Delivery Studio (laundry.html)
    laundrys_data: {
      [SID]: {
        config: {
          shopName: 'คลีนคลาวด์ ซักอบรีด & รับ-ส่งผ้า (ตัวอย่าง)',
          tagline: 'เรียกไรเดอร์รับผ้าถึงคอนโด/บ้าน • ซักสะอาด หอมนุ่ม ส่งคืนตรงเวลา',
          shopLogo: './images/hub/laundry.jpg',
          deliveryFee: 30,
          freeDeliveryMin: 250,
          promptpayId: '0855750995',
          accountName: 'คลีนคลาวด์ ซักอบรีด (ตัวอย่าง)'
        },
        services: {
          ld1: { id: 'ld1', name: 'ซัก-อบ-พับ (ถุงเล็ก ≤ 5 กก.)', unit: 'ถุง', price: 120, image: './images/demo/laundry_1.jpg', description: 'แยกผ้าสี-ผ้าขาว ใช้น้ำยาสูตรอ่อนโยน อบแห้งพร้อมพับเรียบร้อย' },
          ld2: { id: 'ld2', name: 'ซัก-อบ-รีด รายชิ้น (เสื้อเชิ้ต / กางเกง)', unit: 'ชิ้น', price: 25, image: './images/demo/laundry_2.jpg', description: 'รีดไอน้ำเนี๊ยบพร้อมไม้แขวนและถุงคลุมกันฝุ่น' },
          ld3: { id: 'ld3', name: 'ซักผ้านวม / ผ้าปูที่นอน (ขนาด 6 ฟุต)', unit: 'ผืน', price: 180, image: './images/demo/laundry_3.jpg', description: 'ซักฆ่าไรฝุ่นด้วยน้ำอุ่น อบหอมนุ่มฟู' },
          ld4: { id: 'ld4', name: 'ซักแห้งชุดสูท / เดรสออกงาน', unit: 'ชุด', price: 290, image: './images/demo/laundry_4.jpg', description: 'ดูแลผ้าพิเศษแบบถนอมใยผ้า ไม่เสียทรง' }
        },
        orders: {
          lo1: { orderNo: 'LD9021', customerName: 'คุณกานต์ (ตัวอย่าง)', customerPhone: '0891112233', deliveryType: 'delivery', address: 'คอนโดลุมพินี อาคาร B ห้อง 512', pickupSlot: '10:00 - 12:00', items: [{ id: 'ld1', name: 'ซัก-อบ-พับ (ถุงเล็ก ≤ 5 กก.)', price: 120, qty: 2, unit: 'ถุง' }], deliveryFee: 30, totalAmount: 270, status: 'washing', createdAt: NOW - 5400000 }
        }
      }
    },

    // 14. Car Care & Auto Detailing (carcare.html)
    carcares_data: {
      [SID]: {
        config: {
          shopName: 'ออโต้กลอส คาร์แคร์ & อู่บริการ (ตัวอย่าง)',
          tagline: 'ล้างสี ดูดฝุ่น เคลือบแก้ว ซ่อมบำรุง • เช็คสถานะรถได้แบบเรียลไทม์',
          logoUrl: './images/hub/carcare.jpg',
          maxBays: 3,
          depositAmount: 100,
          promptpay: '0855750995',
          bankName: 'ออโต้กลอส คาร์แคร์ (ตัวอย่าง)'
        },
        services: {
          cc1: { id: 'cc1', icon: '🫧', name: 'ล้างสี ดูดฝุ่น + เคลือบแว็กซ์เงาฉ่ำ', desc: 'โฟมล้างรถ pH Neutral ดูดฝุ่นละเอียด เคลือบยางดำ', priceSedan: 280, priceSuv: 350, priceMoto: 150, price: 280, duration: 45, active: true },
          cc2: { id: 'cc2', icon: '✨', name: 'ขัดเคลือบสี + เคลือบเซรามิก 9H', desc: 'ลบรอยขนแมว คืนความเงาลึก ป้องกันคราบน้ำและรังสี UV', priceSedan: 2900, priceSuv: 3500, priceMoto: 990, price: 2900, duration: 150, active: true },
          cc3: { id: 'cc3', icon: '🛋️', name: 'ซักเบาะ พรม + อบโอโซนฆ่าเชื้อภายใน', desc: 'ขจัดคราบฝังลึกและกลิ่นอับ ปลอดภัยต่อเด็กและสัตว์เลี้ยง', priceSedan: 1200, priceSuv: 1500, priceMoto: 350, price: 1200, duration: 90, active: true },
          cc4: { id: 'cc4', icon: '🔧', name: 'เช็คระยะ เปลี่ยนถ่ายน้ำมันเครื่องสังเคราะห์แท้', desc: 'รวมตรวจเช็ค 25 รายการ ลมยาง เบรก และระบบไฟ', priceSedan: 1690, priceSuv: 2190, priceMoto: 450, price: 1690, duration: 60, active: true }
        },
        jobs: {
          jb1: { refCode: 'CC7741', plate: '1กข 8899 กทม.', model: 'Honda Civic สีขาว', carSize: 'sedan', customerName: 'คุณต้น (ตัวอย่าง)', phone: '0891112233', date: TODAY, time: '10:00', items: [{ id: 'cc1', name: 'ล้างสี ดูดฝุ่น + เคลือบแว็กซ์เงาฉ่ำ', price: 280 }], total: 280, status: 'washing', createdAt: NOW - 2400000 },
          jb2: { refCode: 'CC7742', plate: '9ขค 4521 กทม.', model: 'Toyota Fortuner ดำ', carSize: 'suv', customerName: 'คุณบอย (ตัวอย่าง)', phone: '0812223344', date: TODAY, time: '11:00', items: [{ id: 'cc3', name: 'ซักเบาะ พรม + อบโอโซนฆ่าเชื้อภายใน', price: 1500 }], total: 1500, status: 'ready', createdAt: NOW - 4800000 }
        }
      }
    },

    // 15. Pet Spa & Hotel (pet.html)
    pets_data: {
      [SID]: {
        config: { shopName: 'พาวว์วิลล่า เพ็ทสปา & โฮเทล (ตัวอย่าง)', tagline: 'อาบน้ำ-ตัดขน & โรงแรมสัตว์เลี้ยง • แยกเรทน้ำหนัก S/M/L', shopLogo: './images/hub/pet.jpg', depositAmount: 100, promptpayId: '0855750995', accountName: 'พาวว์วิลล่า (ตัวอย่าง)', maxPerSlot: 2 },
        services: {
          ps1: { id: 'ps1', icon: '🫧', name: 'อาบน้ำ + เป่าขน + ตัดเล็บ-เช็ดหู', desc: 'แชมพูออร์แกนิกอ่อนโยนไม่ระคายเคืองผิว', priceS: 350, priceM: 490, priceL: 690, active: true },
          ps2: { id: 'ps2', icon: '✂️', name: 'อาบน้ำ-ตัดขนดีไซน์ครบชุด', desc: 'ตัดแต่งทรงสวยตามสายพันธุ์ พร้อมสปาขนเงา', priceS: 590, priceM: 790, priceL: 1090, active: true },
          ps3: { id: 'ps3', icon: '🏨', name: 'ฝากเลี้ยงห้องแอร์ส่วนตัว (ต่อคืน)', desc: 'ห้องกว้างมีกล้องดูน้อง พาเดินเล่นวันละ 3 รอบ', priceS: 450, priceM: 550, priceL: 750, active: true },
          ps4: { id: 'ps4', icon: '🌿', name: 'สปาโอโซนบำรุงผิวหนัง & ลดขนร่วง', desc: 'เหมาะสำหรับน้องผิวแพ้ง่ายและขนพันกัน', priceS: 290, priceM: 390, priceL: 490, active: true }
        },
        bookings: {
          pb1: { refCode: 'PT5512', petName: 'น้องโมจิ', petType: 'dog', petSize: 's', breed: 'ปอมเมอเรเนียน', ownerName: 'คุณเมย์ (ตัวอย่าง)', phone: '0891112233', date: TODAY, time: '11:00', vaccine: 'ฉีดวัคซีนครบแล้ว', items: [{ id: 'ps2', name: 'อาบน้ำ-ตัดขนดีไซน์ครบชุด', price: 590 }], total: 590, status: 'grooming', createdAt: NOW - 1800000 }
        }
      }
    },

    // 16. Resort & Pool Villa (resort.html)
    resorts_data: {
      [SID]: {
        config: { shopName: 'คีรีลิน พูลวิลล่า & รีสอร์ต (ตัวอย่าง)', tagline: 'จองห้องพักตรงไม่ผ่านนายหน้า • เช็ควันว่างเรียลไทม์', promptpayId: '0855750995', accountName: 'คีรีลิน รีสอร์ต (ตัวอย่าง)', depositPercent: 50 },
        rooms: {
          rm1: { id: 'rm1', name: 'Forest View Pool Villa (2 ห้องนอน)', desc: 'สระว่ายน้ำส่วนตัววิวภูเขา อ่างจากุซซี่ พร้อมอาหารเช้า', maxGuests: 4, priceWeekday: 4900, priceWeekend: 6500, image: './images/demo/resort_1.jpg', active: true },
          rm2: { id: 'rm2', name: 'Garden Deluxe Suite (1 ห้องนอน)', desc: 'ระเบียงชมสวนเงียบสงบ เตียงคิงไซส์ อ่างอาบน้ำ', maxGuests: 2, priceWeekday: 2400, priceWeekend: 3200, image: './images/demo/resort_2.jpg', active: true },
          rm3: { id: 'rm3', name: 'Grand Family Pool Villa (4 ห้องนอน)', desc: 'รองรับกลุ่มเพื่อน/ครอบครัว มีครัว คาราโอเกะ เตาปิ้งย่าง', maxGuests: 10, priceWeekday: 8900, priceWeekend: 11900, image: './images/demo/resort_3.jpg', active: true }
        },
        bookings: {}
      }
    },

    // 17. Repair Center (repair.html)
    repairs_data: {
      [SID]: {
        config: { shopName: 'โปรฟิกซ์ ศูนย์ซ่อมมือถือ คอมฯ & แอร์ (ตัวอย่าง)', tagline: 'ใบรับซ่อมดิจิทัล • อนุมัติราคาออนไลน์ • รับประกันอะไหล่ทุกชิ้น' },
        tickets: {
          tk1: { ticketNo: 'RP8801', category: 'มือถือ / แท็บเล็ต', model: 'iPhone 15 Pro Max', serial: 'SN-IP15-8821', serviceMode: 'drop_off', customerName: 'คุณก้อง (ตัวอย่าง)', phone: '0891112233', symptom: 'หน้าจอแตก สัมผัสไม่ได้บางจุด', quotedPrice: 3900, quoteApproved: false, warrantyDays: 90, techNote: 'เปลี่ยนจอแท้ OLED + ซีลกันน้ำใหม่', status: 'quoted', createdAt: NOW - 3600000 },
          tk2: { ticketNo: 'RP8802', category: 'ล้างแอร์ / ซ่อมแอร์บ้าน', model: 'Daikin Inverter 18,000 BTU', serial: '', serviceMode: 'onsite', customerName: 'คุณแพรว (ตัวอย่าง)', phone: '0812223344', symptom: 'แอร์ไม่ค่อยเย็น มีน้ำหยด', quotedPrice: 800, quoteApproved: true, warrantyDays: 30, techNote: 'ล้างใหญ่ + เช็คน้ำยาแอร์เรียบร้อย', status: 'ready', createdAt: NOW - 7200000 }
        }
      }
    },

    // 18. Florist, Custom Cake & Gift (gift.html)
    gifts_data: {
      [SID]: {
        config: { shopName: 'เบลล่า ฟลอริสต์ & เค้กสั่งทำ (ตัวอย่าง)', tagline: 'จัดช่อดอกไม้ เค้กวันเกิด & กระเช้าของขวัญ • ส่งด่วนพร้อมการ์ดอวยพร', promptpayId: '0855750995', deliveryFee: 80 },
        products: {
          gf1: { id: 'gf1', name: 'ช่อกุหลาบเอกวาดอร์ 20 ดอก (Signature)', category: 'ช่อดอกไม้', price: 1890, desc: 'กุหลาบนำเข้าดอกใหญ่ ห่อกระดาษสไตล์เกาหลีพร้อมโบว์ผ้าซาติน', image: './images/demo/gift_bouquet.jpg', active: true },
          gf2: { id: 'gf2', name: 'เค้กมินิมอลวานิลลาสตรอว์เบอร์รี 1 ปอนด์', category: 'เค้กสั่งทำ', price: 890, desc: 'ครีมสดหวานน้อย เขียนข้อความหน้าเค้กฟรี พร้อมเทียนวันเกิด', image: './images/demo/gift_cake.jpg', active: true },
          gf3: { id: 'gf3', name: 'กระเช้าของขวัญเยี่ยมไข้ / แสดงความยินดี', category: 'กระเช้าของขวัญ', price: 1590, desc: 'จัดดอกไม้สดคู่รังนกและผลไม้พรีเมียม พร้อมการ์ดอวยพร', image: './images/demo/gift_basket.jpg', active: true }
        },
        orders: {
          go1: { orderNo: 'GF3011', productName: 'ช่อกุหลาบเอกวาดอร์ 20 ดอก (Signature)', colorTone: 'โทนพาสเทลครีม-ชมพู', total: 1970, deliveryDate: TODAY, deliverySlot: '13:00 - 16:00', cardMessage: 'Happy Anniversary นะครับ', senderName: 'คุณนนท์', senderPhone: '0891112233', recipientName: 'คุณมายด์', recipientPhone: '0894445566', address: 'อาคารเอ็มไพร์ ทาวเวอร์ ชั้น 18', status: 'delivering', createdAt: NOW - 2400000 }
        }
      }
    },

    // 19. Fitness, Yoga & Muay Thai Studio (fitness.html)
    fitness_data: {
      [SID]: {
        config: { shopName: 'ออรา ฟิตเนส โยคะ & พิลาทิส (ตัวอย่าง)', tagline: 'จองคลาสจำกัดที่นั่ง • แพ็กเกจรายเดือน/รายครั้ง • เช็คอินไว', promptpayId: '0855750995', accountName: 'ออรา สตูดิโอ (ตัวอย่าง)' },
        classes: {
          cl1: { id: 'cl1', name: 'Reformer Pilates (Core & Posture)', schedule: 'จ / พ / ศ • 18:30 น.', trainer: 'ครูแอน', capacity: 8, duration: 60, active: true },
          cl2: { id: 'cl2', name: 'Vinyasa Flow Yoga', schedule: 'อ / พฤ • 19:00 น.', trainer: 'ครูมินท์', capacity: 12, duration: 60, active: true },
          cl3: { id: 'cl3', name: 'Muay Thai Cardio Burn', schedule: 'ทุกวันเสาร์-อาทิตย์ • 10:00 น.', trainer: 'ครูบอย', capacity: 10, duration: 60, active: true }
        },
        packages: {
          pk1: { id: 'pk1', name: 'คอร์ส 10 ครั้ง (ใช้ได้ทุกคลาส)', desc: 'เหมาะสำหรับคนทำงาน เลือกจองคลาสที่สะดวกได้เอง', price: 3900, sessions: 10, validDays: 60, active: true },
          pk2: { id: 'pk2', name: 'สมาชิกรายเดือน Unlimited', desc: 'เข้าได้ไม่จำกัดคลาสตลอด 30 วัน + ฟรีผ้าขนหนู', price: 2490, sessions: 0, validDays: 30, active: true },
          pk3: { id: 'pk3', name: 'ทดลองเล่นรายครั้ง (Drop-in)', desc: 'ลองเข้าคลาสแรกก่อนตัดสินใจสมัครสมาชิก', price: 450, sessions: 1, validDays: 7, active: true }
        },
        bookings: {
          fb1: { classId: 'cl1', className: 'Reformer Pilates (Core & Posture)', memberName: 'คุณจอย (ตัวอย่าง)', phone: '0891112233', status: 'booked', createdAt: NOW - 3600000 }
        },
        members: {
          mb1: { memberName: 'คุณจอย (ตัวอย่าง)', phone: '0891112233', packageName: 'คอร์ส 10 ครั้ง (ใช้ได้ทุกคลาส)', price: 3900, totalSessions: 10, remainingSessions: 7, expireAt: NOW + 45 * 86400000, status: 'active', createdAt: NOW - 15 * 86400000 }
        }
      }
    }
  };

  // ================= 2. In-Memory Firebase RTDB Mock Engine =================
  const listeners = []; // { path, event, cb }
  let pushSeq = 1;

  function normPath(p) {
    return String(p || '').replace(/^\/+|\/+$/g, '');
  }
  function clone(v) {
    return v === undefined ? null : JSON.parse(JSON.stringify(v));
  }
  function getAt(path) {
    const clean = normPath(path);
    if (!clean) return clone(DB_TREE);
    const parts = clean.split('/');
    let cur = DB_TREE;
    for (let i = 0; i < parts.length; i++) {
      if (cur == null || typeof cur !== 'object') return null;
      cur = cur[parts[i]];
    }
    return cur === undefined ? null : clone(cur);
  }
  function setAt(path, val) {
    const clean = normPath(path);
    if (!clean) return;
    const parts = clean.split('/');
    let cur = DB_TREE;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    if (val === null || val === undefined) delete cur[parts[parts.length - 1]];
    else cur[parts[parts.length - 1]] = clone(val);
    notify(clean);
  }
  function makeSnap(path, val) {
    const clean = normPath(path);
    const key = clean ? clean.split('/').pop() : null;
    return {
      key,
      val: () => clone(val),
      exists: () => val !== null && val !== undefined,
      forEach: (fn) => {
        if (val && typeof val === 'object') {
          Object.keys(val).forEach(k => fn(makeSnap(clean ? `${clean}/${k}` : k, val[k])));
        }
      },
      child: (sub) => makeSnap(clean ? `${clean}/${sub}` : sub, getAt(clean ? `${clean}/${sub}` : sub))
    };
  }
  function notify(changedPath) {
    listeners.forEach(l => {
      if (l.event === 'value') {
        if (
          changedPath === l.path ||
          changedPath.startsWith(l.path + '/') ||
          l.path.startsWith(changedPath + '/') ||
          l.path === ''
        ) {
          try { l.cb(makeSnap(l.path, getAt(l.path))); } catch (_) {}
        }
      }
    });
  }

  function makeRef(path) {
    const clean = normPath(path);
    const key = clean ? clean.split('/').pop() : null;
    const api = {
      key,
      child(sub) { return makeRef(clean ? `${clean}/${normPath(sub)}` : normPath(sub)); },
      parent: clean.includes('/') ? makeRef(clean.slice(0, clean.lastIndexOf('/'))) : null,
      limitToLast() { return api; },
      limitToFirst() { return api; },
      orderByChild() { return api; },
      orderByKey() { return api; },
      equalTo() { return api; },
      on(event, cb) {
        if (typeof cb !== 'function') return cb;
        listeners.push({ path: clean, event, cb });
        if (event === 'value') {
          setTimeout(() => { try { cb(makeSnap(clean, getAt(clean))); } catch (_) {} }, 10);
        }
        return cb;
      },
      off(event, cb) {
        for (let i = listeners.length - 1; i >= 0; i--) {
          if (listeners[i].path === clean && (!event || listeners[i].event === event) && (!cb || listeners[i].cb === cb)) {
            listeners.splice(i, 1);
          }
        }
      },
      once(event, cb) {
        const snap = makeSnap(clean, getAt(clean));
        if (typeof cb === 'function') setTimeout(() => cb(snap), 5);
        return Promise.resolve(snap);
      },
      set(val, cb) {
        setAt(clean, val);
        if (typeof cb === 'function') cb(null);
        return Promise.resolve();
      },
      update(obj, cb) {
        if (obj && typeof obj === 'object') {
          Object.keys(obj).forEach(k => setAt(clean ? `${clean}/${k}` : k, obj[k]));
        }
        if (typeof cb === 'function') cb(null);
        return Promise.resolve();
      },
      remove(cb) {
        setAt(clean, null);
        if (typeof cb === 'function') cb(null);
        return Promise.resolve();
      },
      push(val, cb) {
        const newKey = 'demo_' + Date.now().toString(36) + '_' + (pushSeq++);
        const childRef = makeRef(clean ? `${clean}/${newKey}` : newKey);
        if (val !== undefined) setAt(clean ? `${clean}/${newKey}` : newKey, val);
        const p = Promise.resolve(childRef);
        p.key = newKey;
        p.child = childRef.child;
        p.set = childRef.set;
        if (typeof cb === 'function') cb(null);
        return p;
      },
      transaction(updateFn, onComplete) {
        const cur = getAt(clean);
        const next = updateFn(cur);
        if (next !== undefined) setAt(clean, next);
        const snap = makeSnap(clean, getAt(clean));
        if (typeof onComplete === 'function') onComplete(null, true, snap);
        return Promise.resolve({ committed: true, snapshot: snap });
      }
    };
    return api;
  }

  function patchFirebase() {
    if (!global.firebase) return;
    const mockDb = {
      ref: (p) => makeRef(p || ''),
      ServerValue: { TIMESTAMP: Date.now() }
    };
    global.firebase.database = function () { return mockDb; };
    global.firebase.database.ServerValue = mockDb.ServerValue;
  }

  patchFirebase();

  // ================= 3. Sleek Floating Demo Switcher Bar =================
  const DEMO_PAGES = [
    { file: 'index.html',     label: '🍜 ร้านอาหาร & คาเฟ่' },
    { file: 'salon.html',     label: '💈 เสริมสวย ทำเล็บ & คลินิก' },
    { file: 'laundry.html',   label: '🧺 ซักอบรีด & รับ-ส่งผ้า' },
    { file: 'carcare.html',   label: '🚗 คาร์แคร์ & อู่ซ่อมรถ' },
    { file: 'pet.html',       label: '🐾 อาบน้ำ-ตัดขน & โรงแรมสัตว์' },
    { file: 'resort.html',    label: '🏡 รีสอร์ต & พูลวิลล่า' },
    { file: 'repair.html',    label: '🔧 ศูนย์ซ่อมมือถือ คอมฯ & แอร์' },
    { file: 'gift.html',      label: '💐 ร้านดอกไม้ เค้ก & ของขวัญ' },
    { file: 'fitness.html',   label: '🏋️ ฟิตเนส โยคะ & ค่ายมวย' },
    { file: 'franchise.html', label: '🏢 คลังกลางแฟรนไชส์ B2B' },
    { file: 'egg.html',       label: '🥚 ฟาร์มไข่ FIFO' },
    { file: 'dimsum.html',    label: '🥟 ร้านติ่มซำ' },
    { file: 'retail.html',    label: '🏪 ร้านค้าปลีก POS' },
    { file: 'pharmacy.html',  label: '💊 ร้านขายยา' },
    { file: 'court.html',     label: '🏸 สนามแบดมินตัน' },
    { file: 'tailor.html',    label: '👗 ร้านตัดชุด' },
    { file: 'lotto.html',     label: '🎟️ แผงลอตเตอรี่' },
    { file: 'course.html',    label: '🎓 คอร์สเรียนออนไลน์' },
    { file: 'dorm.html',      label: '🏠 หอพัก & อพาร์ตเมนต์' },
    { file: 'demo.html?biz=stock', label: '📦 คลังสินค้ากลาง' }
  ];

  function mountDemoBanner() {
    if (!document.body || document.getElementById('sapsong-demo-topbar')) return;
    document.body.classList.add('sapsong-demo-active');
    if (!document.getElementById('sapsong-demo-bar-style')) {
      const ds = document.createElement('style');
      ds.id = 'sapsong-demo-bar-style';
      ds.textContent = `
        body.sapsong-demo-active #sapsong-pwa-bar { display: none !important; }
        body.sapsong-demo-active #floating-cart-bar,
        body.sapsong-demo-active #cart-bar { bottom: 68px !important; }
        #sapsong-demo-topbar {
          position: fixed;
          bottom: 12px;
          right: 12px;
          z-index: 35;
          background: #11100e;
          color: #f4f1ea;
          border: 1.5px solid #cdbb8c;
          border-radius: 16px;
          padding: 7px 11px;
          display: flex;
          flex-wrap: nowrap;
          align-items: center;
          gap: 7px;
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.34);
          font-family: Prompt, system-ui, sans-serif;
          font-size: 12px;
          max-width: calc(100vw - 24px);
        }
        #sapsong-demo-topbar select {
          background: #252d21;
          color: #fffefa;
          border: 1px solid rgba(205, 187, 140, 0.45);
          border-radius: 10px;
          padding: 4px 8px;
          font-size: 12px;
          font-family: inherit;
          outline: none;
          cursor: pointer;
          min-width: 0;
        }
        @media (max-width: 640px) {
          #sapsong-demo-topbar {
            left: 10px;
            right: 10px;
            bottom: 10px;
            padding: 6px 8px;
            gap: 6px;
            justify-content: space-between;
            max-width: none;
          }
          #sapsong-demo-topbar .demo-lbl-full { display: none; }
          #sapsong-demo-topbar select { flex: 1; font-size: 11.5px; padding: 4px 6px; }
          #sapsong-demo-topbar a { font-size: 11.5px; padding: 4px 9px; }
        }
      `;
      document.head.appendChild(ds);
    }
    const curFile = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const bar = document.createElement('div');
    bar.id = 'sapsong-demo-topbar';
    bar.className = 'no-print';

    const badge = document.createElement('span');
    badge.style.cssText = 'color:#cdbb8c;font-weight:800;white-space:nowrap;';
    badge.innerHTML = '✨<span class="demo-lbl-full"> โหมดทดลองระบบจริง</span>';

    const sel = document.createElement('select');
    DEMO_PAGES.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.file.includes('?') ? `./${p.file}` : `./${p.file}?shop=${SID}&demo=1`;
      opt.textContent = p.label;
      if (p.file.toLowerCase() === curFile) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.onchange = () => { location.href = sel.value; };

    const back = document.createElement('a');
    back.href = './hub.html';
    back.textContent = '← HUB';
    back.style.cssText = 'background:#cdbb8c;color:#141311;font-weight:800;padding:4px 10px;border-radius:10px;text-decoration:none;white-space:nowrap;flex-shrink:0;';

    bar.appendChild(badge);
    bar.appendChild(sel);
    bar.appendChild(back);
    document.body.appendChild(bar);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(mountDemoBanner, 200));
  } else {
    setTimeout(mountDemoBanner, 200);
  }
})(window);
