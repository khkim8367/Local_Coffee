/**
 * 우리동네 카페 (OUR TABLE) - 공통 API 및 실시간 동기화 레이어
 *
 * - 미리보기 모드(localStorage + BroadcastChannel)와 운영 모드(Firebase API)를 추상화합니다.
 * - 모든 상태 전이, 가격 계산, 중복 요청 방지, 세션/권한 검증은 서버 계약(PRD 05, 19, 20)을 따릅니다.
 */
(function (global) {
  'use strict';

  const C = global.OurTableConstants;
  const CFG = global.OurTableConfig;

  function ApiError(code, message, details) {
    const err = new Error(message || C.ERROR_MESSAGES[code] || '오류가 발생했습니다.');
    err.name = 'ApiError';
    err.code = code;
    err.details = details || null;
    return err;
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function generateId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function hashPayload(obj) {
    const str = JSON.stringify(obj);
    let hash = 0;
    for (let i = 0; i < str.length; i += 1) {
      hash = (hash << 5) - hash + str.charCodeAt(i);
      hash |= 0;
    }
    return String(hash);
  }

  function createSeedDb() {
    const now = Date.now();
    const min = 60 * 1000;
    const t1 = new Date(now - 18 * min).toISOString();
    const t2 = new Date(now - 7 * min).toISOString();
    const t3 = new Date(now - 2 * min).toISOString();

    const menus = [
      {
        id: 'menu_americano',
        storeId: C.STORE_ID,
        categoryId: 'cat_coffee',
        name: '아메리카노',
        price: 3500,
        photoUrl: '../assets/images/americano.svg',
        description: '고소하고 깔끔한 데일리 에스프레소',
        optionGroups: [
          {
            id: 'temperature',
            name: '온도 선택',
            required: true,
            min: 1,
            max: 1,
            choices: [
              { id: 'hot', name: 'HOT', extraPrice: 0, active: true },
              { id: 'ice', name: 'ICE', extraPrice: 0, active: true },
            ],
          },
          {
            id: 'extra',
            name: '추가 옵션',
            required: false,
            min: 0,
            max: 2,
            choices: [
              { id: 'shot', name: '샷 추가', extraPrice: 500, active: true },
              { id: 'decaf', name: '디카페인 변경', extraPrice: 500, active: true },
            ],
          },
        ],
        isSoldOut: false,
        active: true,
        sortOrder: 1,
        version: 1,
        createdAt: t1,
        updatedAt: t1,
      },
      {
        id: 'menu_latte',
        storeId: C.STORE_ID,
        categoryId: 'cat_coffee',
        name: '카페라떼',
        price: 4500,
        photoUrl: '../assets/images/latte.svg',
        description: '부드러운 우유와 깊은 에스프레소의 조화',
        optionGroups: [
          {
            id: 'temperature',
            name: '온도 선택',
            required: true,
            min: 1,
            max: 1,
            choices: [
              { id: 'hot', name: 'HOT', extraPrice: 0, active: true },
              { id: 'ice', name: 'ICE', extraPrice: 0, active: true },
            ],
          },
          {
            id: 'extra',
            name: '추가 옵션',
            required: false,
            min: 0,
            max: 3,
            choices: [
              { id: 'shot', name: '샷 추가', extraPrice: 500, active: true },
              { id: 'vanilla', name: '바닐라 시럽', extraPrice: 500, active: true },
              { id: 'oat', name: '오트 밀크 변경', extraPrice: 700, active: true },
            ],
          },
        ],
        isSoldOut: false,
        active: true,
        sortOrder: 2,
        version: 1,
        createdAt: t1,
        updatedAt: t1,
      },
      {
        id: 'menu_einspanner',
        storeId: C.STORE_ID,
        categoryId: 'cat_coffee',
        name: '아인슈페너',
        price: 5500,
        photoUrl: '../assets/images/einspanner.svg',
        description: '쫀쫀한 수제 크림이 올라간 시그니처 커피',
        optionGroups: [
          {
            id: 'temperature',
            name: '온도 선택',
            required: true,
            min: 1,
            max: 1,
            choices: [
              { id: 'ice', name: 'ICE', extraPrice: 0, active: true },
              { id: 'hot', name: 'HOT', extraPrice: 0, active: true },
            ],
          },
          {
            id: 'extra',
            name: '추가 옵션',
            required: false,
            min: 0,
            max: 1,
            choices: [{ id: 'shot', name: '샷 추가', extraPrice: 500, active: true }],
          },
        ],
        isSoldOut: false,
        active: true,
        sortOrder: 3,
        version: 1,
        createdAt: t1,
        updatedAt: t1,
      },
      {
        id: 'menu_matcha',
        storeId: C.STORE_ID,
        categoryId: 'cat_noncoffee',
        name: '제주 말차라떼',
        price: 5000,
        photoUrl: '../assets/images/matcha-latte.svg',
        description: '진한 제주 말차와 우유가 어우러진 라떼',
        optionGroups: [
          {
            id: 'temperature',
            name: '온도 선택',
            required: true,
            min: 1,
            max: 1,
            choices: [
              { id: 'ice', name: 'ICE', extraPrice: 0, active: true },
              { id: 'hot', name: 'HOT', extraPrice: 0, active: true },
            ],
          },
          {
            id: 'extra',
            name: '추가 옵션',
            required: false,
            min: 0,
            max: 1,
            choices: [{ id: 'shot', name: '에스프레소 샷 추가', extraPrice: 500, active: true }],
          },
        ],
        isSoldOut: false,
        active: true,
        sortOrder: 4,
        version: 1,
        createdAt: t1,
        updatedAt: t1,
      },
      {
        id: 'menu_strawberry',
        storeId: C.STORE_ID,
        categoryId: 'cat_noncoffee',
        name: '생딸기 에이드',
        price: 5500,
        photoUrl: '../assets/images/strawberry-ade.svg',
        description: '상큼한 수제 딸기청과 탄산의 청량함 (ICE 전용)',
        optionGroups: [
          {
            id: 'temperature',
            name: '온도 선택',
            required: true,
            min: 1,
            max: 1,
            choices: [{ id: 'ice', name: 'ICE', extraPrice: 0, active: true }],
          },
        ],
        isSoldOut: false,
        active: true,
        sortOrder: 5,
        version: 1,
        createdAt: t1,
        updatedAt: t1,
      },
      {
        id: 'menu_earlgrey',
        storeId: C.STORE_ID,
        categoryId: 'cat_noncoffee',
        name: '얼그레이 티',
        price: 4500,
        photoUrl: '../assets/images/earl-grey.svg',
        description: '은은한 베르가못 향의 클래식 홍차',
        optionGroups: [
          {
            id: 'temperature',
            name: '온도 선택',
            required: true,
            min: 1,
            max: 1,
            choices: [
              { id: 'hot', name: 'HOT', extraPrice: 0, active: true },
              { id: 'ice', name: 'ICE', extraPrice: 0, active: true },
            ],
          },
        ],
        isSoldOut: false,
        active: true,
        sortOrder: 6,
        version: 1,
        createdAt: t1,
        updatedAt: t1,
      },
      {
        id: 'menu_tiramisu',
        storeId: C.STORE_ID,
        categoryId: 'cat_dessert',
        name: '마스카포네 티라미수',
        price: 6000,
        photoUrl: '../assets/images/tiramisu.svg',
        description: '에스프레소 시트와 진한 마스카포네 치즈',
        optionGroups: [],
        isSoldOut: false,
        active: true,
        sortOrder: 7,
        version: 1,
        createdAt: t1,
        updatedAt: t1,
      },
      {
        id: 'menu_croissant',
        storeId: C.STORE_ID,
        categoryId: 'cat_dessert',
        name: '버터 크루아상',
        price: 4000,
        photoUrl: '../assets/images/croissant.svg',
        description: '프랑스산 발효 버터로 구운 바삭한 크루아상',
        optionGroups: [
          {
            id: 'warm',
            name: '제공 방식',
            required: true,
            min: 1,
            max: 1,
            choices: [
              { id: 'warm_yes', name: '따뜻하게 데우기', extraPrice: 0, active: true },
              { id: 'warm_no', name: '그대로', extraPrice: 0, active: true },
            ],
          },
        ],
        isSoldOut: true,
        active: true,
        sortOrder: 8,
        version: 1,
        createdAt: t1,
        updatedAt: t1,
      },
    ];

    return {
      store: {
        id: C.STORE_ID,
        name: C.STORE_NAME,
        timezone: 'Asia/Seoul',
        active: true,
      },
      settings: {
        storeId: C.STORE_ID,
        openingHours: { open: '09:00', close: '21:00', isOpen: true },
        notificationEnabled: true,
        maxQuantity: 10,
        retentionDays: 365,
      },
      users: [
        {
          uid: 'admin_01',
          storeId: C.STORE_ID,
          email: 'owner@ourtable.local',
          role: 'admin',
          active: true,
          displayName: '김사장 (관리자)',
        },
        {
          uid: 'staff_01',
          storeId: C.STORE_ID,
          email: 'staff@ourtable.local',
          role: 'staff',
          active: true,
          displayName: '이직원 (카운터)',
        },
      ],
      tables: [
        { id: 'table_01', storeId: C.STORE_ID, tableNumber: '01', active: true, currentSessionId: 'sess_01', registrationCode: '1001' },
        { id: 'table_02', storeId: C.STORE_ID, tableNumber: '02', active: true, currentSessionId: 'sess_02', registrationCode: '1002' },
        { id: 'table_03', storeId: C.STORE_ID, tableNumber: '03', active: true, currentSessionId: 'sess_03', registrationCode: '1003' },
        { id: 'table_04', storeId: C.STORE_ID, tableNumber: '04', active: true, currentSessionId: null, registrationCode: '1004' },
        { id: 'table_05', storeId: C.STORE_ID, tableNumber: '05', active: true, currentSessionId: null, registrationCode: '1005' },
        { id: 'table_06', storeId: C.STORE_ID, tableNumber: '06', active: true, currentSessionId: null, registrationCode: '1006' },
      ],
      devices: [
        { id: 'dev_01', storeId: C.STORE_ID, tableId: 'table_01', active: true, credentialVersion: 1, registeredAt: t1, lastSeenAt: t2 },
        { id: 'dev_02', storeId: C.STORE_ID, tableId: 'table_02', active: true, credentialVersion: 1, registeredAt: t1, lastSeenAt: t3 },
        { id: 'dev_03', storeId: C.STORE_ID, tableId: 'table_03', active: true, credentialVersion: 1, registeredAt: t1, lastSeenAt: t3 },
      ],
      tableSessions: [
        { id: 'sess_01', storeId: C.STORE_ID, tableId: 'table_01', status: 'open', openedAt: t1, closedAt: null, openedBy: 'staff_01', closedBy: null },
        { id: 'sess_02', storeId: C.STORE_ID, tableId: 'table_02', status: 'open', openedAt: t2, closedAt: null, openedBy: 'staff_01', closedBy: null },
        { id: 'sess_03', storeId: C.STORE_ID, tableId: 'table_03', status: 'open', openedAt: t2, closedAt: null, openedBy: 'staff_01', closedBy: null },
      ],
      categories: [
        { id: 'cat_coffee', storeId: C.STORE_ID, name: '커피', sortOrder: 1, active: true },
        { id: 'cat_noncoffee', storeId: C.STORE_ID, name: '논커피', sortOrder: 2, active: true },
        { id: 'cat_dessert', storeId: C.STORE_ID, name: '디저트', sortOrder: 3, active: true },
      ],
      menus,
      orderCounter: 2,
      orders: [
        {
          id: 'ord_seed_001',
          storeId: C.STORE_ID,
          tableId: 'table_01',
          tableNumber: '01',
          sessionId: 'sess_01',
          orderNumber: '001',
          totalAmount: 8500,
          status: C.ORDER_STATUS.PREPARING,
          paymentStatus: C.PAYMENT_STATUS.PAID,
          idempotencyKey: 'seed_req_001',
          createdAt: t2,
          paidAt: new Date(now - 6 * min).toISOString(),
          paidBy: 'staff_01',
          startedAt: new Date(now - 5 * min).toISOString(),
          completedAt: null,
          collectedAt: null,
          refundedAt: null,
          cancelledAt: null,
          cancelReason: null,
          updatedAt: new Date(now - 5 * min).toISOString(),
          version: 3,
        },
        {
          id: 'ord_seed_002',
          storeId: C.STORE_ID,
          tableId: 'table_02',
          tableNumber: '02',
          sessionId: 'sess_02',
          orderNumber: '002',
          totalAmount: 5500,
          status: C.ORDER_STATUS.RECEIVED,
          paymentStatus: C.PAYMENT_STATUS.UNPAID,
          idempotencyKey: 'seed_req_002',
          createdAt: t3,
          paidAt: null,
          paidBy: null,
          startedAt: null,
          completedAt: null,
          collectedAt: null,
          refundedAt: null,
          cancelledAt: null,
          cancelReason: null,
          updatedAt: t3,
          version: 1,
        },
      ],
      orderItems: [
        {
          id: 'oi_seed_001',
          storeId: C.STORE_ID,
          orderId: 'ord_seed_001',
          menuId: 'menu_americano',
          menuName: '아메리카노',
          unitPrice: 3500,
          selectedOptions: [
            { groupId: 'temperature', groupName: '온도 선택', choiceId: 'ice', choiceName: 'ICE', extraPrice: 0 },
            { groupId: 'extra', groupName: '추가 옵션', choiceId: 'shot', choiceName: '샷 추가', extraPrice: 500 },
          ],
          quantity: 1,
          subtotal: 4000,
        },
        {
          id: 'oi_seed_002',
          storeId: C.STORE_ID,
          orderId: 'ord_seed_001',
          menuId: 'menu_latte',
          menuName: '카페라떼',
          unitPrice: 4500,
          selectedOptions: [
            { groupId: 'temperature', groupName: '온도 선택', choiceId: 'hot', choiceName: 'HOT', extraPrice: 0 },
          ],
          quantity: 1,
          subtotal: 4500,
        },
        {
          id: 'oi_seed_003',
          storeId: C.STORE_ID,
          orderId: 'ord_seed_002',
          menuId: 'menu_einspanner',
          menuName: '아인슈페너',
          unitPrice: 5500,
          selectedOptions: [
            { groupId: 'temperature', groupName: '온도 선택', choiceId: 'ice', choiceName: 'ICE', extraPrice: 0 },
          ],
          quantity: 1,
          subtotal: 5500,
        },
      ],
      orderStatusLogs: [
        {
          id: 'osl_001',
          storeId: C.STORE_ID,
          orderId: 'ord_seed_001',
          kind: 'order',
          previousStatus: '-',
          newStatus: 'received',
          changedBy: 'table_01',
          reason: null,
          changedAt: t2,
        },
        {
          id: 'osl_002',
          storeId: C.STORE_ID,
          orderId: 'ord_seed_001',
          kind: 'payment',
          previousStatus: 'unpaid',
          newStatus: 'paid',
          changedBy: 'staff_01',
          reason: '카운터 결제 확인',
          changedAt: new Date(now - 6 * min).toISOString(),
        },
        {
          id: 'osl_003',
          storeId: C.STORE_ID,
          orderId: 'ord_seed_001',
          kind: 'order',
          previousStatus: 'received',
          newStatus: 'preparing',
          changedBy: 'staff_01',
          reason: null,
          changedAt: new Date(now - 5 * min).toISOString(),
        },
        {
          id: 'osl_004',
          storeId: C.STORE_ID,
          orderId: 'ord_seed_002',
          kind: 'order',
          previousStatus: '-',
          newStatus: 'received',
          changedBy: 'table_02',
          reason: null,
          changedAt: t3,
        },
      ],
      orderRequests: [
        { id: 'req_001', storeId: C.STORE_ID, sessionId: 'sess_01', requestKey: 'seed_req_001', payloadHash: 'seed', orderId: 'ord_seed_001', createdAt: t2 },
        { id: 'req_002', storeId: C.STORE_ID, sessionId: 'sess_02', requestKey: 'seed_req_002', payloadHash: 'seed', orderId: 'ord_seed_002', createdAt: t3 },
      ],
      auditLogs: [],
    };
  }

  function loadDb() {
    try {
      const raw = localStorage.getItem(CFG.STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (e) {
      console.warn('DB 로드 실패, 초기화합니다.', e);
    }
    const seed = createSeedDb();
    saveDb(seed, false);
    return seed;
  }

  const listeners = new Set();
  let bc = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(CFG.CHANNEL_NAME);
      bc.onmessage = () => {
        notifyListeners();
      };
    }
  } catch (e) {
    // file:// 환경 등에서 BroadcastChannel 미지원 시 storage 이벤트로 대체
  }

  global.addEventListener('storage', (e) => {
    if (e.key === CFG.STORAGE_KEY) {
      notifyListeners();
    }
  });

  function notifyListeners() {
    const db = loadDb();
    listeners.forEach((cb) => {
      try {
        cb(db);
      } catch (err) {
        console.error(err);
      }
    });
  }

  function saveDb(db, broadcast = true) {
    localStorage.setItem(CFG.STORAGE_KEY, JSON.stringify(db));
    if (broadcast) {
      if (bc) {
        try {
          bc.postMessage({ updatedAt: Date.now() });
        } catch (e) {}
      }
      notifyListeners();
    }
  }

  function subscribe(callback) {
    listeners.add(callback);
    callback(loadDb());
    return () => listeners.delete(callback);
  }

  function getDeviceCredential() {
    try {
      const raw = localStorage.getItem(CFG.DEVICE_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  function setDeviceCredential(cred) {
    if (!cred) {
      localStorage.removeItem(CFG.DEVICE_STORAGE_KEY);
    } else {
      localStorage.setItem(CFG.DEVICE_STORAGE_KEY, JSON.stringify(cred));
    }
  }

  function getOwnerSession() {
    try {
      const raw = localStorage.getItem(CFG.OWNER_SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  function setOwnerSession(user) {
    if (!user) {
      localStorage.removeItem(CFG.OWNER_SESSION_KEY);
    } else {
      localStorage.setItem(CFG.OWNER_SESSION_KEY, JSON.stringify(user));
    }
  }

  function requireStaffOrAdmin(actor) {
    if (!actor) throw ApiError(C.ERROR_CODES.UNAUTHENTICATED);
    const db = loadDb();
    const user = db.users.find((u) => u.uid === actor.uid && u.active);
    if (!user || (user.role !== 'admin' && user.role !== 'staff')) {
      throw ApiError(C.ERROR_CODES.FORBIDDEN);
    }
    return { db, user };
  }

  function requireAdmin(actor) {
    const { db, user } = requireStaffOrAdmin(actor);
    if (user.role !== 'admin') {
      throw ApiError(C.ERROR_CODES.FORBIDDEN, '관리자 권한이 필요합니다.');
    }
    return { db, user };
  }

  // ==================== API01 ~ API11 ====================

  /** API01: 기기 등록/인증 */
  async function registerDeviceByCode(code) {
    const db = loadDb();
    const clean = String(code || '').trim();
    const table = db.tables.find((t) => t.registrationCode === clean && t.active);
    if (!table) {
      throw ApiError(C.ERROR_CODES.INVALID_INPUT, '유효하지 않은 기기 등록 코드입니다.');
    }
    let device = db.devices.find((d) => d.tableId === table.id && d.active);
    if (!device) {
      device = {
        id: generateId('dev'),
        storeId: C.STORE_ID,
        tableId: table.id,
        active: true,
        credentialVersion: 1,
        registeredAt: nowIso(),
        lastSeenAt: nowIso(),
      };
      db.devices.push(device);
    } else {
      device.lastSeenAt = nowIso();
    }
    saveDb(db);
    const cred = {
      deviceId: device.id,
      tableId: table.id,
      tableNumber: table.tableNumber,
      credentialVersion: device.credentialVersion,
    };
    setDeviceCredential(cred);
    return cred;
  }

  /** 손님 기기 상태 검증 및 현재 세션 데이터 조회 */
  async function getCustomerContext() {
    const db = loadDb();
    const cred = getDeviceCredential();
    if (!cred) {
      return { registered: false, table: null, session: null, orders: [], settings: db.settings };
    }
    const device = db.devices.find(
      (d) => d.id === cred.deviceId && d.tableId === cred.tableId && d.active && d.credentialVersion === cred.credentialVersion
    );
    if (!device) {
      return { registered: false, table: null, session: null, orders: [], settings: db.settings };
    }
    const table = db.tables.find((t) => t.id === device.tableId && t.active);
    if (!table) {
      return { registered: false, table: null, session: null, orders: [], settings: db.settings };
    }
    const session = table.currentSessionId
      ? db.tableSessions.find((s) => s.id === table.currentSessionId && s.status === 'open')
      : null;

    if (!session) {
      return { registered: true, device, table, session: null, orders: [], settings: db.settings };
    }

    const orders = db.orders
      .filter((o) => o.sessionId === session.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((o) => ({
        ...o,
        items: db.orderItems.filter((oi) => oi.orderId === o.id),
      }));

    return { registered: true, device, table, session, orders, settings: db.settings };
  }

  /** API02: 공개 메뉴 조회 */
  async function getMenus() {
    const db = loadDb();
    return {
      categories: db.categories.filter((c) => c.active).sort((a, b) => a.sortOrder - b.sortOrder),
      menus: db.menus.filter((m) => m.active).sort((a, b) => a.sortOrder - b.sortOrder),
    };
  }

  /** API03: 주문 생성 (가격·옵션·품절·세션·중복 요청 검증) */
  async function createOrder({ sessionId, items, requestKey }) {
    const db = loadDb();
    const cred = getDeviceCredential();
    if (!cred) throw ApiError(C.ERROR_CODES.UNAUTHENTICATED);

    const device = db.devices.find(
      (d) => d.id === cred.deviceId && d.active && d.credentialVersion === cred.credentialVersion
    );
    if (!device) throw ApiError(C.ERROR_CODES.UNAUTHENTICATED);

    if (!db.settings.openingHours.isOpen) {
      throw ApiError(C.ERROR_CODES.STORE_CLOSED);
    }

    const table = db.tables.find((t) => t.id === device.tableId && t.active);
    if (!table || table.currentSessionId !== sessionId) {
      throw ApiError(C.ERROR_CODES.SESSION_CLOSED);
    }
    const session = db.tableSessions.find((s) => s.id === sessionId && s.status === 'open');
    if (!session) throw ApiError(C.ERROR_CODES.SESSION_CLOSED);

    if (!Array.isArray(items) || items.length === 0 || !requestKey) {
      throw ApiError(C.ERROR_CODES.INVALID_INPUT, '주문할 메뉴를 선택해 주세요.');
    }

    const payloadHash = hashPayload({ sessionId, items });
    const existingReq = db.orderRequests.find((r) => r.sessionId === sessionId && r.requestKey === requestKey);
    if (existingReq) {
      if (existingReq.payloadHash !== payloadHash) {
        throw ApiError(C.ERROR_CODES.STATE_CONFLICT, '동일한 요청 키에 다른 주문 내용이 전달되었습니다.');
      }
      const existingOrder = db.orders.find((o) => o.id === existingReq.orderId);
      if (existingOrder) {
        return {
          ...existingOrder,
          items: db.orderItems.filter((oi) => oi.orderId === existingOrder.id),
        };
      }
    }

    const validatedItems = [];
    let totalAmount = 0;

    for (const item of items) {
      const menu = db.menus.find((m) => m.id === item.menuId);
      if (!menu || !menu.active || menu.isSoldOut) {
        throw ApiError(C.ERROR_CODES.SOLD_OUT, `'${menu ? menu.name : '선택한 메뉴'}'는 현재 품절이거나 판매 중지되었습니다.`);
      }
      if (typeof item.version === 'number' && menu.version !== item.version) {
        throw ApiError(C.ERROR_CODES.PRICE_CHANGED, `'${menu.name}'의 가격 또는 옵션이 변경되었습니다. 다시 확인해 주세요.`);
      }
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty < 1 || qty > db.settings.maxQuantity) {
        throw ApiError(C.ERROR_CODES.INVALID_INPUT, `수량은 1~${db.settings.maxQuantity}개 사이여야 합니다.`);
      }

      const selectedIds = Array.isArray(item.optionIds) ? item.optionIds : [];
      const selectedOptions = [];
      let extraSum = 0;

      for (const grp of menu.optionGroups || []) {
        const activeChoices = (grp.choices || []).filter((ch) => ch.active !== false);
        const picked = activeChoices.filter((ch) => selectedIds.includes(ch.id));
        if (grp.required && picked.length < (grp.min || 1)) {
          throw ApiError(C.ERROR_CODES.INVALID_INPUT, `'${menu.name}'의 필수 옵션(${grp.name})을 선택해 주세요.`);
        }
        if (grp.max && picked.length > grp.max) {
          throw ApiError(C.ERROR_CODES.INVALID_INPUT, `'${menu.name}'의 '${grp.name}' 옵션 선택 수를 초과했습니다.`);
        }
        for (const ch of picked) {
          const ep = Number(ch.extraPrice) || 0;
          extraSum += ep;
          selectedOptions.push({
            groupId: grp.id,
            groupName: grp.name,
            choiceId: ch.id,
            choiceName: ch.name,
            extraPrice: ep,
          });
        }
      }

      const subtotal = (menu.price + extraSum) * qty;
      totalAmount += subtotal;
      validatedItems.push({
        menuId: menu.id,
        menuName: menu.name,
        unitPrice: menu.price,
        selectedOptions,
        quantity: qty,
        subtotal,
      });
    }

    const nextNum = (db.orderCounter || 0) + 1;
    db.orderCounter = nextNum;
    const orderNumber = String(nextNum).padStart(3, '0');
    const orderId = generateId('ord');
    const createdAt = nowIso();

    const newOrder = {
      id: orderId,
      storeId: C.STORE_ID,
      tableId: table.id,
      tableNumber: table.tableNumber,
      sessionId: session.id,
      orderNumber,
      totalAmount,
      status: C.ORDER_STATUS.RECEIVED,
      paymentStatus: C.PAYMENT_STATUS.UNPAID,
      idempotencyKey: requestKey,
      createdAt,
      paidAt: null,
      paidBy: null,
      startedAt: null,
      completedAt: null,
      collectedAt: null,
      refundedAt: null,
      cancelledAt: null,
      cancelReason: null,
      updatedAt: createdAt,
      version: 1,
    };

    const orderItemsToSave = validatedItems.map((vi) => ({
      id: generateId('oi'),
      storeId: C.STORE_ID,
      orderId,
      ...vi,
    }));

    db.orders.push(newOrder);
    db.orderItems.push(...orderItemsToSave);
    db.orderStatusLogs.push({
      id: generateId('osl'),
      storeId: C.STORE_ID,
      orderId,
      kind: 'order',
      previousStatus: '-',
      newStatus: C.ORDER_STATUS.RECEIVED,
      changedBy: table.id,
      reason: null,
      changedAt: createdAt,
    });
    db.orderRequests.push({
      id: generateId('req'),
      storeId: C.STORE_ID,
      sessionId: session.id,
      requestKey,
      payloadHash,
      orderId,
      createdAt,
    });

    saveDb(db);
    return { ...newOrder, items: orderItemsToSave };
  }

  /** API11: 주문 요청 결과 조회 */
  async function getOrderByRequestKey(sessionId, requestKey) {
    const db = loadDb();
    const req = db.orderRequests.find((r) => r.sessionId === sessionId && r.requestKey === requestKey);
    if (!req) return null;
    const order = db.orders.find((o) => o.id === req.orderId);
    if (!order) return null;
    return { ...order, items: db.orderItems.filter((oi) => oi.orderId === order.id) };
  }

  /** API08: 카운터 결제 확인 (직원/관리자) */
  async function confirmPayment(actor, orderId, expectedVersion) {
    const { db, user } = requireStaffOrAdmin(actor);
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw ApiError(C.ERROR_CODES.INVALID_INPUT, '주문을 찾을 수 없습니다.');
    if (order.version !== expectedVersion) throw ApiError(C.ERROR_CODES.STATE_CONFLICT);
    if (order.status === C.ORDER_STATUS.CANCELLED) {
      throw ApiError(C.ERROR_CODES.STATE_CONFLICT, '취소된 주문은 결제 확인할 수 없습니다.');
    }
    if (order.paymentStatus !== C.PAYMENT_STATUS.UNPAID) {
      throw ApiError(C.ERROR_CODES.STATE_CONFLICT, '이미 결제 확인된 주문입니다.');
    }

    const ts = nowIso();
    order.paymentStatus = C.PAYMENT_STATUS.PAID;
    order.paidAt = ts;
    order.paidBy = user.uid;
    order.updatedAt = ts;
    order.version += 1;

    db.orderStatusLogs.push({
      id: generateId('osl'),
      storeId: C.STORE_ID,
      orderId: order.id,
      kind: 'payment',
      previousStatus: C.PAYMENT_STATUS.UNPAID,
      newStatus: C.PAYMENT_STATUS.PAID,
      changedBy: user.uid,
      reason: '카운터 결제 확인',
      changedAt: ts,
    });

    saveDb(db);
    return order;
  }

  /** API04: 제조/수령 상태 변경 (직원/관리자) */
  async function updateOrderStatus(actor, orderId, nextStatus, expectedVersion) {
    const { db, user } = requireStaffOrAdmin(actor);
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw ApiError(C.ERROR_CODES.INVALID_INPUT, '주문을 찾을 수 없습니다.');
    if (order.version !== expectedVersion) throw ApiError(C.ERROR_CODES.STATE_CONFLICT);

    const prev = order.status;
    const ts = nowIso();

    if (nextStatus === C.ORDER_STATUS.PREPARING) {
      if (order.paymentStatus !== C.PAYMENT_STATUS.PAID) {
        throw ApiError(C.ERROR_CODES.PAYMENT_REQUIRED);
      }
      if (prev !== C.ORDER_STATUS.RECEIVED) {
        throw ApiError(C.ERROR_CODES.STATE_CONFLICT);
      }
      order.startedAt = ts;
    } else if (nextStatus === C.ORDER_STATUS.READY) {
      if (prev !== C.ORDER_STATUS.PREPARING) {
        throw ApiError(C.ERROR_CODES.STATE_CONFLICT);
      }
      order.completedAt = ts;
    } else if (nextStatus === C.ORDER_STATUS.COLLECTED) {
      if (prev !== C.ORDER_STATUS.READY) {
        throw ApiError(C.ERROR_CODES.STATE_CONFLICT);
      }
      order.collectedAt = ts;
    } else {
      throw ApiError(C.ERROR_CODES.INVALID_INPUT, '허용되지 않은 상태 변경입니다.');
    }

    order.status = nextStatus;
    order.updatedAt = ts;
    order.version += 1;

    db.orderStatusLogs.push({
      id: generateId('osl'),
      storeId: C.STORE_ID,
      orderId: order.id,
      kind: 'order',
      previousStatus: prev,
      newStatus: nextStatus,
      changedBy: user.uid,
      reason: null,
      changedAt: ts,
    });

    saveDb(db);
    return order;
  }

  /** API07: 주문 취소 (사유 필수) */
  async function cancelOrder(actor, orderId, reason, expectedVersion) {
    const { db, user } = requireStaffOrAdmin(actor);
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) throw ApiError(C.ERROR_CODES.INVALID_INPUT, '취소 사유를 반드시 입력해 주세요.');

    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw ApiError(C.ERROR_CODES.INVALID_INPUT, '주문을 찾을 수 없습니다.');
    if (order.version !== expectedVersion) throw ApiError(C.ERROR_CODES.STATE_CONFLICT);
    if (order.status === C.ORDER_STATUS.CANCELLED) {
      throw ApiError(C.ERROR_CODES.STATE_CONFLICT, '이미 취소된 주문입니다.');
    }
    if (order.status === C.ORDER_STATUS.COLLECTED && user.role !== 'admin') {
      throw ApiError(C.ERROR_CODES.FORBIDDEN, '수령 완료된 주문은 관리자만 정정 기록할 수 있습니다.');
    }

    const prev = order.status;
    const ts = nowIso();
    order.status = C.ORDER_STATUS.CANCELLED;
    order.cancelledAt = ts;
    order.cancelReason = cleanReason;
    order.updatedAt = ts;
    order.version += 1;

    db.orderStatusLogs.push({
      id: generateId('osl'),
      storeId: C.STORE_ID,
      orderId: order.id,
      kind: 'cancel',
      previousStatus: prev,
      newStatus: C.ORDER_STATUS.CANCELLED,
      changedBy: user.uid,
      reason: cleanReason,
      changedAt: ts,
    });
    db.auditLogs.push({
      id: generateId('aud'),
      storeId: C.STORE_ID,
      actorId: user.uid,
      action: 'ORDER_CANCELLED',
      targetId: order.id,
      createdAt: ts,
      changeSummary: { orderNumber: order.orderNumber, reason: cleanReason },
    });

    saveDb(db);
    return order;
  }

  /** API07-2: 외부 환불 확인 기록 (자동 환불 없음) */
  async function confirmRefund(actor, orderId, reason, expectedVersion) {
    const { db, user } = requireAdmin(actor);
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw ApiError(C.ERROR_CODES.INVALID_INPUT, '주문을 찾을 수 없습니다.');
    if (order.version !== expectedVersion) throw ApiError(C.ERROR_CODES.STATE_CONFLICT);
    if (order.paymentStatus !== C.PAYMENT_STATUS.PAID) {
      throw ApiError(C.ERROR_CODES.STATE_CONFLICT, '결제 완료 상태의 주문만 환불 확인을 기록할 수 있습니다.');
    }

    const ts = nowIso();
    order.paymentStatus = C.PAYMENT_STATUS.REFUNDED;
    order.refundedAt = ts;
    order.updatedAt = ts;
    order.version += 1;

    db.orderStatusLogs.push({
      id: generateId('osl'),
      storeId: C.STORE_ID,
      orderId: order.id,
      kind: 'refund',
      previousStatus: C.PAYMENT_STATUS.PAID,
      newStatus: C.PAYMENT_STATUS.REFUNDED,
      changedBy: user.uid,
      reason: String(reason || '').trim() || '카운터 외부 환불 확인',
      changedAt: ts,
    });

    saveDb(db);
    return order;
  }

  /** API05: 메뉴 품절 변경 (직원/관리자) 및 메뉴 등록/수정 (관리자) */
  async function toggleMenuSoldOut(actor, menuId, isSoldOut) {
    const { db, user } = requireStaffOrAdmin(actor);
    const menu = db.menus.find((m) => m.id === menuId);
    if (!menu) throw ApiError(C.ERROR_CODES.INVALID_INPUT, '메뉴를 찾을 수 없습니다.');
    menu.isSoldOut = Boolean(isSoldOut);
    menu.updatedAt = nowIso();
    db.auditLogs.push({
      id: generateId('aud'),
      storeId: C.STORE_ID,
      actorId: user.uid,
      action: 'MENU_SOLDOUT_CHANGED',
      targetId: menu.id,
      createdAt: nowIso(),
      changeSummary: { name: menu.name, isSoldOut: menu.isSoldOut },
    });
    saveDb(db);
    return menu;
  }

  async function saveMenu(actor, menuPayload) {
    const { db, user } = requireAdmin(actor);
    const name = String(menuPayload.name || '').trim();
    const price = Number(menuPayload.price);
    if (!name) throw ApiError(C.ERROR_CODES.INVALID_INPUT, '메뉴 이름을 입력해 주세요.');
    if (!Number.isInteger(price) || price < 0) {
      throw ApiError(C.ERROR_CODES.INVALID_INPUT, '가격은 0원 이상의 정수여야 합니다.');
    }
    const ts = nowIso();
    if (menuPayload.id) {
      const existing = db.menus.find((m) => m.id === menuPayload.id);
      if (!existing) throw ApiError(C.ERROR_CODES.INVALID_INPUT, '수정할 메뉴를 찾을 수 없습니다.');
      existing.categoryId = menuPayload.categoryId || existing.categoryId;
      existing.name = name;
      existing.price = price;
      existing.description = String(menuPayload.description || '');
      existing.photoUrl = menuPayload.photoUrl || existing.photoUrl;
      existing.optionGroups = Array.isArray(menuPayload.optionGroups) ? menuPayload.optionGroups : existing.optionGroups;
      existing.isSoldOut = Boolean(menuPayload.isSoldOut);
      existing.active = menuPayload.active !== false;
      existing.sortOrder = Number(menuPayload.sortOrder) || existing.sortOrder;
      existing.version += 1;
      existing.updatedAt = ts;
      db.auditLogs.push({
        id: generateId('aud'),
        storeId: C.STORE_ID,
        actorId: user.uid,
        action: 'MENU_UPDATED',
        targetId: existing.id,
        createdAt: ts,
        changeSummary: { name: existing.name, price: existing.price, active: existing.active },
      });
      saveDb(db);
      return existing;
    } else {
      const newMenu = {
        id: generateId('menu'),
        storeId: C.STORE_ID,
        categoryId: menuPayload.categoryId || 'cat_coffee',
        name,
        price,
        photoUrl: menuPayload.photoUrl || '../assets/images/americano.svg',
        description: String(menuPayload.description || ''),
        optionGroups: Array.isArray(menuPayload.optionGroups) ? menuPayload.optionGroups : [],
        isSoldOut: Boolean(menuPayload.isSoldOut),
        active: menuPayload.active !== false,
        sortOrder: Number(menuPayload.sortOrder) || db.menus.length + 1,
        version: 1,
        createdAt: ts,
        updatedAt: ts,
      };
      db.menus.push(newMenu);
      db.auditLogs.push({
        id: generateId('aud'),
        storeId: C.STORE_ID,
        actorId: user.uid,
        action: 'MENU_CREATED',
        targetId: newMenu.id,
        createdAt: ts,
        changeSummary: { name: newMenu.name, price: newMenu.price },
      });
      saveDb(db);
      return newMenu;
    }
  }

  /** 메뉴 삭제 (관리자 전용, 기존 주문 스냅샷은 보존됨) */
  async function deleteMenu(actor, menuId) {
    const { db, user } = requireAdmin(actor);
    const idx = db.menus.findIndex((m) => m.id === menuId);
    if (idx < 0) {
      throw ApiError(C.ERROR_CODES.INVALID_INPUT, '삭제할 메뉴를 찾을 수 없습니다.');
    }
    const [removed] = db.menus.splice(idx, 1);
    db.auditLogs.push({
      id: generateId('aud'),
      storeId: C.STORE_ID,
      actorId: user.uid,
      action: 'MENU_DELETED',
      targetId: removed.id,
      createdAt: nowIso(),
      changeSummary: { name: removed.name, price: removed.price },
    });
    saveDb(db);
    return removed;
  }

  /** API09: 테이블 세션 열기 / 종료 / 예외 종료 */
  async function manageSession(actor, tableId, action, reason) {
    const { db, user } = requireStaffOrAdmin(actor);
    const table = db.tables.find((t) => t.id === tableId && t.active);
    if (!table) throw ApiError(C.ERROR_CODES.INVALID_INPUT, '테이블을 찾을 수 없습니다.');
    const ts = nowIso();

    if (action === 'open') {
      if (table.currentSessionId) {
        const cur = db.tableSessions.find((s) => s.id === table.currentSessionId && s.status === 'open');
        if (cur) throw ApiError(C.ERROR_CODES.STATE_CONFLICT, '이미 이용 중인 세션이 있습니다.');
      }
      const sess = {
        id: generateId('sess'),
        storeId: C.STORE_ID,
        tableId: table.id,
        status: 'open',
        openedAt: ts,
        closedAt: null,
        openedBy: user.uid,
        closedBy: null,
      };
      db.tableSessions.push(sess);
      table.currentSessionId = sess.id;
      saveDb(db);
      return sess;
    }

    if (action === 'close' || action === 'force_close') {
      const sess = db.tableSessions.find((s) => s.id === table.currentSessionId && s.status === 'open');
      if (!sess) throw ApiError(C.ERROR_CODES.STATE_CONFLICT, '열려 있는 세션이 없습니다.');

      const sessionOrders = db.orders.filter((o) => o.sessionId === sess.id);
      const pendingOrders = sessionOrders.filter(
        (o) =>
          o.status !== C.ORDER_STATUS.CANCELLED &&
          (o.paymentStatus === C.PAYMENT_STATUS.UNPAID ||
            [C.ORDER_STATUS.RECEIVED, C.ORDER_STATUS.PREPARING, C.ORDER_STATUS.READY].includes(o.status))
      );

      if (action === 'close' && pendingOrders.length > 0) {
        throw ApiError(
          C.ERROR_CODES.STATE_CONFLICT,
          `미결제 또는 미수령 주문이 ${pendingOrders.length}건 있어 세션을 종료할 수 없습니다.`
        );
      }

      if (action === 'force_close') {
        if (user.role !== 'admin') {
          throw ApiError(C.ERROR_CODES.FORBIDDEN, '예외 강제 종료는 관리자만 가능합니다.');
        }
        if (!String(reason || '').trim()) {
          throw ApiError(C.ERROR_CODES.INVALID_INPUT, '예외 종료 사유를 입력해 주세요.');
        }
        db.auditLogs.push({
          id: generateId('aud'),
          storeId: C.STORE_ID,
          actorId: user.uid,
          action: 'SESSION_FORCE_CLOSED',
          targetId: sess.id,
          createdAt: ts,
          changeSummary: { tableNumber: table.tableNumber, reason: reason.trim(), pendingCount: pendingOrders.length },
        });
      }

      sess.status = 'closed';
      sess.closedAt = ts;
      sess.closedBy = user.uid;
      table.currentSessionId = null;
      saveDb(db);
      return sess;
    }

    throw ApiError(C.ERROR_CODES.INVALID_INPUT);
  }

  /** 기기 등록 해제 / 코드 재발급 (관리자) */
  async function resetTableDevice(actor, tableId) {
    const { db, user } = requireAdmin(actor);
    const table = db.tables.find((t) => t.id === tableId);
    if (!table) throw ApiError(C.ERROR_CODES.INVALID_INPUT);
    db.devices.forEach((d) => {
      if (d.tableId === tableId && d.active) {
        d.active = false;
        d.credentialVersion += 1;
      }
    });
    table.registrationCode = String(Math.floor(1000 + Math.random() * 9000));
    db.auditLogs.push({
      id: generateId('aud'),
      storeId: C.STORE_ID,
      actorId: user.uid,
      action: 'DEVICE_REVOKED',
      targetId: tableId,
      createdAt: nowIso(),
      changeSummary: { tableNumber: table.tableNumber, newCode: table.registrationCode },
    });
    saveDb(db);
    return table;
  }

  /** 테이블 추가 (관리자 전용) */
  async function addTable(actor, rawTableNumber) {
    const { db, user } = requireAdmin(actor);
    let tableNumber = String(rawTableNumber || '').trim();
    if (!tableNumber) {
      throw ApiError(C.ERROR_CODES.INVALID_INPUT, '테이블 번호 또는 이름을 입력해 주세요.');
    }
    if (/^\d$/.test(tableNumber)) {
      tableNumber = `0${tableNumber}`;
    }
    const duplicate = db.tables.find((t) => t.active && t.tableNumber === tableNumber);
    if (duplicate) {
      throw ApiError(C.ERROR_CODES.STATE_CONFLICT, `'${tableNumber}'번 테이블이 이미 존재합니다.`);
    }

    const newTable = {
      id: generateId('table'),
      storeId: C.STORE_ID,
      tableNumber,
      active: true,
      currentSessionId: null,
      registrationCode: String(Math.floor(1000 + Math.random() * 9000)),
    };
    db.tables.push(newTable);
    db.auditLogs.push({
      id: generateId('aud'),
      storeId: C.STORE_ID,
      actorId: user.uid,
      action: 'TABLE_CREATED',
      targetId: newTable.id,
      createdAt: nowIso(),
      changeSummary: { tableNumber: newTable.tableNumber, registrationCode: newTable.registrationCode },
    });
    saveDb(db);
    return newTable;
  }

  /** 테이블 삭제 (관리자 전용, 이용 중인 세션이 없을 때만 허용) */
  async function deleteTable(actor, tableId) {
    const { db, user } = requireAdmin(actor);
    const table = db.tables.find((t) => t.id === tableId && t.active);
    if (!table) {
      throw ApiError(C.ERROR_CODES.INVALID_INPUT, '삭제할 테이블을 찾을 수 없습니다.');
    }
    if (table.currentSessionId) {
      const openSess = db.tableSessions.find(
        (s) => s.id === table.currentSessionId && s.status === 'open'
      );
      if (openSess) {
        throw ApiError(
          C.ERROR_CODES.STATE_CONFLICT,
          '이용 중인 세션이 있는 테이블은 삭제할 수 없습니다. 먼저 세션을 종료해 주세요.'
        );
      }
    }

    table.active = false;
    db.devices.forEach((d) => {
      if (d.tableId === table.id && d.active) {
        d.active = false;
        d.credentialVersion += 1;
      }
    });
    db.auditLogs.push({
      id: generateId('aud'),
      storeId: C.STORE_ID,
      actorId: user.uid,
      action: 'TABLE_DELETED',
      targetId: table.id,
      createdAt: nowIso(),
      changeSummary: { tableNumber: table.tableNumber },
    });
    saveDb(db);
    return table;
  }

  /** 설정 저장 (관리자) */
  async function updateSettings(actor, partialSettings) {
    const { db, user } = requireAdmin(actor);
    db.settings = {
      ...db.settings,
      ...partialSettings,
      openingHours: {
        ...db.settings.openingHours,
        ...(partialSettings.openingHours || {}),
      },
    };
    db.auditLogs.push({
      id: generateId('aud'),
      storeId: C.STORE_ID,
      actorId: user.uid,
      action: 'SETTINGS_UPDATED',
      targetId: C.STORE_ID,
      createdAt: nowIso(),
      changeSummary: partialSettings,
    });
    saveDb(db);
    return db.settings;
  }

  /** 승인된 Google 계정 로그인 시뮬레이션 (미리보기 모드) */
  async function loginOwner(emailOrUid) {
    const db = loadDb();
    const user = db.users.find(
      (u) => (u.uid === emailOrUid || u.email === emailOrUid) && u.active
    );
    if (!user) {
      throw ApiError(C.ERROR_CODES.FORBIDDEN, '승인되지 않은 계정입니다. 관리자에게 권한 등록을 요청하세요.');
    }
    setOwnerSession(user);
    return user;
  }

  async function logoutOwner() {
    setOwnerSession(null);
  }

  /** 미리보기 데이터 초기화 */
  async function resetDemoDatabase() {
    const seed = createSeedDb();
    saveDb(seed);
    return seed;
  }

  global.OurTableApi = {
    ApiError,
    subscribe,
    loadDb,
    getDeviceCredential,
    setDeviceCredential,
    getOwnerSession,
    registerDeviceByCode,
    getCustomerContext,
    getMenus,
    createOrder,
    getOrderByRequestKey,
    confirmPayment,
    updateOrderStatus,
    cancelOrder,
    confirmRefund,
    toggleMenuSoldOut,
    saveMenu,
    deleteMenu,
    manageSession,
    resetTableDevice,
    addTable,
    deleteTable,
    updateSettings,
    loginOwner,
    logoutOwner,
    resetDemoDatabase,
  };
})(window);
