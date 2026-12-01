/**
 * 우리동네 카페 (OUR TABLE) - 카운터 · 관리자 웹앱 (T01~T08)
 */
(function (global) {
  'use strict';

  const C = global.OurTableConstants;
  const Api = global.OurTableApi;
  const root = document.getElementById('owner-root');

  const state = {
    user: Api.getOwnerSession(),
    route: 'T02', // T02 | T04 | T05 | T06 | T07 | T08
    db: Api.loadDb(),
    orderFilter: 'active', // active | unpaid | received | preparing | ready | done
    menuCategoryFilter: 'all',
    soundActive: false,
    knownOrderIds: new Set((Api.loadDb().orders || []).map((o) => o.id)),
    banner: { type: '', text: '' },
    modal: null, // { type: 'orderDetail', orderId } | { type: 'menuEdit', menu }
    historyFilter: {
      period: 'this_month', // today | last_7 | this_month | all | custom
      startDate: C.getSeoulDateString(),
      endDate: C.getSeoulDateString(),
      tableId: 'all',
      status: 'all',
      paymentStatus: 'all',
    },
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function setBanner(type, text) {
    state.banner = { type, text };
    render();
  }

  function clearBanner() {
    state.banner = { type: '', text: '' };
  }

  /** Web Audio API 기반 신규 주문 알림음 (외부 오디오 파일 실패 방지) */
  function playChime() {
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.12);
        gain.gain.setValueAtTime(0.18, now + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.26);
      });
    } catch (e) {}
  }

  function handleNewOrderNotification(db) {
    const orders = db.orders || [];
    let hasNew = false;
    orders.forEach((o) => {
      if (!state.knownOrderIds.has(o.id)) {
        state.knownOrderIds.add(o.id);
        hasNew = true;
      }
    });
    if (hasNew && state.user && state.soundActive) {
      playChime();
    }
  }

  // ==================== T01 로그인 ====================
  function renderLogin() {
    root.innerHTML = `
      <div class="login-shell">
        <div class="login-card">
          <div class="login-logo">OUR TABLE 관리</div>
          <p class="login-sub">우리동네 카페 카운터 · 관리자 시스템 (미리보기 모드)</p>
          ${state.banner.text ? `<div class="alert-banner alert-${state.banner.type === 'error' ? 'error' : 'success'}">${escapeHtml(state.banner.text)}</div>` : ''}
          <div class="login-btn-stack">
            <button id="btn-login-admin" class="btn btn-primary btn-lg" type="button">
              Google 로그인 · 관리자 (김사장)
            </button>
            <button id="btn-login-staff" class="btn btn-outline btn-lg" type="button">
              Google 로그인 · 직원 (이직원)
            </button>
            <button id="btn-login-denied" class="btn btn-danger-outline" type="button">
              미승인 계정 로그인 테스트
            </button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-login-admin').addEventListener('click', async () => {
      try {
        clearBanner();
        state.user = await Api.loginOwner('admin_01');
        state.route = 'T02';
        render();
      } catch (err) {
        setBanner('error', err.message);
      }
    });

    document.getElementById('btn-login-staff').addEventListener('click', async () => {
      try {
        clearBanner();
        state.user = await Api.loginOwner('staff_01');
        state.route = 'T02';
        render();
      } catch (err) {
        setBanner('error', err.message);
      }
    });

    document.getElementById('btn-login-denied').addEventListener('click', async () => {
      try {
        await Api.loginOwner('unknown@example.com');
      } catch (err) {
        setBanner('error', err.message);
      }
    });
  }

  // ==================== T02 실시간 주문 ====================
  function renderT02() {
    const db = state.db;
    const orders = db.orders || [];
    const items = db.orderItems || [];

    const activeOrders = orders.filter(
      (o) => o.status !== C.ORDER_STATUS.COLLECTED && o.status !== C.ORDER_STATUS.CANCELLED
    );
    const unpaidCount = activeOrders.filter((o) => o.paymentStatus === C.PAYMENT_STATUS.UNPAID).length;
    const waitPrepCount = activeOrders.filter(
      (o) => o.paymentStatus === C.PAYMENT_STATUS.PAID && o.status === C.ORDER_STATUS.RECEIVED
    ).length;
    const prepCount = activeOrders.filter((o) => o.status === C.ORDER_STATUS.PREPARING).length;
    const readyCount = activeOrders.filter((o) => o.status === C.ORDER_STATUS.READY).length;

    let filtered = orders;
    if (state.orderFilter === 'active') {
      filtered = activeOrders;
    } else if (state.orderFilter === 'unpaid') {
      filtered = activeOrders.filter((o) => o.paymentStatus === C.PAYMENT_STATUS.UNPAID);
    } else if (state.orderFilter === 'received') {
      filtered = activeOrders.filter(
        (o) => o.paymentStatus === C.PAYMENT_STATUS.PAID && o.status === C.ORDER_STATUS.RECEIVED
      );
    } else if (state.orderFilter === 'preparing') {
      filtered = activeOrders.filter((o) => o.status === C.ORDER_STATUS.PREPARING);
    } else if (state.orderFilter === 'ready') {
      filtered = activeOrders.filter((o) => o.status === C.ORDER_STATUS.READY);
    } else if (state.orderFilter === 'done') {
      filtered = orders.filter(
        (o) => o.status === C.ORDER_STATUS.COLLECTED || o.status === C.ORDER_STATUS.CANCELLED
      );
    }

    // 오래된 주문 우선 정렬 (완료/취소 탭은 최신순)
    filtered = [...filtered].sort((a, b) =>
      state.orderFilter === 'done'
        ? new Date(b.createdAt) - new Date(a.createdAt)
        : new Date(a.createdAt) - new Date(b.createdAt)
    );

    const cardsHtml = filtered.length === 0
      ? `<div class="panel" style="text-align:center; padding:40px; color:var(--text-muted);">해당 상태의 주문이 없습니다.</div>`
      : `<div class="order-cards-grid">
          ${filtered
            .map((o) => {
              const oItems = items.filter((it) => it.orderId === o.id);
              const isUnpaid = o.paymentStatus === C.PAYMENT_STATUS.UNPAID && o.status !== C.ORDER_STATUS.CANCELLED;
              let actionBtn = '';
              if (o.status !== C.ORDER_STATUS.CANCELLED) {
                if (o.paymentStatus === C.PAYMENT_STATUS.UNPAID) {
                  actionBtn = `<button class="btn btn-warning" data-pay="${escapeHtml(o.id)}" data-ver="${o.version}" type="button">결제 확인</button>`;
                } else if (o.status === C.ORDER_STATUS.RECEIVED) {
                  actionBtn = `<button class="btn btn-info" data-status="${escapeHtml(o.id)}" data-next="preparing" data-ver="${o.version}" type="button">제조 시작</button>`;
                } else if (o.status === C.ORDER_STATUS.PREPARING) {
                  actionBtn = `<button class="btn btn-primary" data-status="${escapeHtml(o.id)}" data-next="ready" data-ver="${o.version}" type="button">제조 완료</button>`;
                } else if (o.status === C.ORDER_STATUS.READY) {
                  actionBtn = `<button class="btn btn-primary" data-status="${escapeHtml(o.id)}" data-next="collected" data-ver="${o.version}" type="button">수령 완료</button>`;
                }
              }

              const payPill =
                o.paymentStatus === 'paid'
                  ? '<span class="pill pill-green">결제 완료</span>'
                  : o.paymentStatus === 'refunded'
                  ? '<span class="pill pill-gray">환불 확인</span>'
                  : '<span class="pill pill-amber">결제 대기</span>';

              const statusPillClass =
                o.status === 'cancelled'
                  ? 'pill-red'
                  : o.status === 'ready'
                  ? 'pill-green'
                  : o.status === 'preparing'
                  ? 'pill-blue'
                  : 'pill-gray';

              return `
                <article class="order-card ${isUnpaid ? 'highlight-unpaid' : ''}">
                  <div class="order-card-head">
                    <div>
                      <div class="order-title">${escapeHtml(o.tableNumber)}번 테이블 · #${escapeHtml(o.orderNumber)}</div>
                      <div class="order-meta">${C.formatTime(o.createdAt)} 접수</div>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                      ${payPill}
                      <span class="pill ${statusPillClass}">${C.ORDER_STATUS_LABEL[o.status] || o.status}</span>
                    </div>
                  </div>
                  <div class="order-items-box">
                    ${oItems
                      .map(
                        (it) => `
                        <div>
                          <div class="order-line">
                            <span>${escapeHtml(it.menuName)} × ${it.quantity}</span>
                            <span>${C.formatKRW(it.subtotal)}</span>
                          </div>
                          <div class="order-line-opts">
                            ${(it.selectedOptions || []).map((op) => op.choiceName).join(', ') || '기본'}
                          </div>
                        </div>
                      `
                      )
                      .join('')}
                  </div>
                  <div class="order-card-foot">
                    <div class="order-total">${C.formatKRW(o.totalAmount)}</div>
                    <div class="order-actions">
                      <button class="btn btn-outline" data-detail="${escapeHtml(o.id)}" type="button">상세</button>
                      ${actionBtn}
                    </div>
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>`;

    return `
      <div class="summary-strip">
        <div class="stat-card"><div class="stat-label">신규 · 결제 대기</div><div class="stat-value" style="color:var(--warning);">${unpaidCount}</div></div>
        <div class="stat-card"><div class="stat-label">제조 대기</div><div class="stat-value" style="color:var(--info);">${waitPrepCount}</div></div>
        <div class="stat-card"><div class="stat-label">만드는 중</div><div class="stat-value">${prepCount}</div></div>
        <div class="stat-card"><div class="stat-label">수령 대기</div><div class="stat-value" style="color:var(--accent);">${readyCount}</div></div>
      </div>

      <div class="filter-bar">
        ${[
          ['active', `진행 중 전체 (${activeOrders.length})`],
          ['unpaid', `결제 대기 (${unpaidCount})`],
          ['received', `제조 대기 (${waitPrepCount})`],
          ['preparing', `만드는 중 (${prepCount})`],
          ['ready', `수령 대기 (${readyCount})`],
          ['done', '완료 / 취소'],
        ]
          .map(
            ([key, label]) =>
              `<button class="filter-tab ${state.orderFilter === key ? 'active' : ''}" data-filter="${key}" type="button">${label}</button>`
          )
          .join('')}
      </div>

      ${cardsHtml}
    `;
  }

  // ==================== T04 메뉴 관리 ====================
  function renderT04() {
    const isAdmin = state.user.role === 'admin';
    const categories = state.db.categories || [];
    const menus = (state.db.menus || [])
      .filter((m) => state.menuCategoryFilter === 'all' || m.categoryId === state.menuCategoryFilter)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return `
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">메뉴 · 가격 · 품절 관리</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${isAdmin ? '<button id="btn-add-menu" class="btn btn-primary" type="button">+ 메뉴 추가</button>' : ''}
          </div>
        </div>

        <div class="filter-bar">
          <button class="filter-tab ${state.menuCategoryFilter === 'all' ? 'active' : ''}" data-mcat="all" type="button">전체</button>
          ${categories
            .map(
              (c) =>
                `<button class="filter-tab ${state.menuCategoryFilter === c.id ? 'active' : ''}" data-mcat="${escapeHtml(c.id)}" type="button">${escapeHtml(c.name)}</button>`
            )
            .join('')}
        </div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>사진</th>
                <th>메뉴명</th>
                <th>카테고리</th>
                <th>가격</th>
                <th>품절 상태</th>
                <th>판매 여부</th>
                ${isAdmin ? '<th>관리</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${menus
                .map((m) => {
                  const cat = categories.find((c) => c.id === m.categoryId);
                  return `
                    <tr>
                      <td><img class="thumb-sm" src="${escapeHtml(m.photoUrl)}" alt="${escapeHtml(m.name)}" /></td>
                      <td><strong>${escapeHtml(m.name)}</strong><div class="order-meta">v${m.version}</div></td>
                      <td>${escapeHtml(cat ? cat.name : '-')}</td>
                      <td><strong>${C.formatKRW(m.price)}</strong></td>
                      <td>
                        <button class="btn ${m.isSoldOut ? 'btn-danger-outline' : 'btn-outline'}" data-toggle-soldout="${escapeHtml(m.id)}" data-val="${m.isSoldOut ? '0' : '1'}" type="button">
                          ${m.isSoldOut ? '품절 (해제하기)' : '판매 중 (품절 처리)'}
                        </button>
                      </td>
                      <td>${m.active ? '<span class="pill pill-green">활성</span>' : '<span class="pill pill-gray">비활성</span>'}</td>
                      ${
                        isAdmin
                          ? `<td>
                              <div style="display:flex; gap:6px;">
                                <button class="btn btn-outline" data-edit-menu="${escapeHtml(m.id)}" type="button">수정</button>
                                <button class="btn btn-danger-outline" data-delete-menu="${escapeHtml(m.id)}" data-menu-name="${escapeHtml(m.name)}" type="button">삭제</button>
                              </div>
                            </td>`
                          : ''
                      }
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ==================== T05 테이블 관리 ====================
  function renderT05() {
    const isAdmin = state.user.role === 'admin';
    const db = state.db;
    const activeTables = (db.tables || []).filter((t) => t.active !== false);

    return `
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">테이블 세션 및 기기 관리 (${activeTables.length}개)</h2>
          ${
            isAdmin
              ? `<form id="form-add-table" style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                  <input id="input-new-table-num" class="input" type="text" placeholder="테이블 번호 (예: 07)" maxlength="10" style="width:180px;" required />
                  <button class="btn btn-primary" type="submit">+ 테이블 추가</button>
                </form>`
              : ''
          }
        </div>
        <div class="tables-grid">
          ${activeTables
            .map((t) => {
              const sess = t.currentSessionId
                ? (db.tableSessions || []).find((s) => s.id === t.currentSessionId && s.status === 'open')
                : null;
              const device = (db.devices || []).find((d) => d.tableId === t.id && d.active);
              const sessOrders = sess ? (db.orders || []).filter((o) => o.sessionId === sess.id) : [];
              const pendingCount = sessOrders.filter(
                (o) =>
                  o.status !== 'cancelled' &&
                  (o.paymentStatus === 'unpaid' || ['received', 'preparing', 'ready'].includes(o.status))
              ).length;

              return `
                <div class="table-card ${sess ? 'open' : ''}">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <strong style="font-size:18px;">${escapeHtml(t.tableNumber)}번 테이블</strong>
                    ${sess ? '<span class="pill pill-green">이용 중</span>' : '<span class="pill pill-gray">빈 테이블</span>'}
                  </div>
                  <div class="order-meta">
                    기기: ${device ? '등록됨' : '미등록'} · 등록코드: <strong>${escapeHtml(t.registrationCode)}</strong>
                  </div>
                  <div class="order-meta">
                    현재 세션 주문: ${sessOrders.length}건 (미결제·미수령 ${pendingCount}건)
                  </div>
                  <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px;">
                    ${
                      sess
                        ? `<button class="btn btn-outline" data-sess-action="close" data-table="${escapeHtml(t.id)}" type="button">세션 종료</button>`
                        : `<button class="btn btn-primary" data-sess-action="open" data-table="${escapeHtml(t.id)}" type="button">세션 열기</button>`
                    }
                    ${
                      isAdmin && sess && pendingCount > 0
                        ? `<button class="btn btn-danger-outline" data-sess-action="force_close" data-table="${escapeHtml(t.id)}" type="button">예외 종료</button>`
                        : ''
                    }
                    ${
                      isAdmin
                        ? `<button class="btn btn-outline" data-reset-device="${escapeHtml(t.id)}" type="button">코드 재발급</button>
                           <button class="btn btn-danger-outline" data-delete-table="${escapeHtml(t.id)}" data-table-num="${escapeHtml(t.tableNumber)}" type="button">삭제</button>`
                        : ''
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  // ==================== T06 주문 이력 & Excel ====================
  function getFilteredHistoryOrders() {
    const f = state.historyFilter;
    const todayStr = C.getSeoulDateString();
    let startStr = '1970-01-01';
    let endStr = '2999-12-31';

    if (f.period === 'today') {
      startStr = todayStr;
      endStr = todayStr;
    } else if (f.period === 'last_7') {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      startStr = C.getSeoulDateString(d);
      endStr = todayStr;
    } else if (f.period === 'this_month') {
      startStr = `${todayStr.slice(0, 7)}-01`;
      endStr = todayStr;
    } else if (f.period === 'custom') {
      startStr = f.startDate || todayStr;
      endStr = f.endDate || todayStr;
    }

    const filtered = (state.db.orders || []).filter((o) => {
      const oDate = C.getSeoulDateString(o.createdAt);
      if (oDate < startStr || oDate > endStr) return false;
      if (f.tableId !== 'all' && o.tableId !== f.tableId) return false;
      if (f.status !== 'all' && o.status !== f.status) return false;
      if (f.paymentStatus !== 'all' && o.paymentStatus !== f.paymentStatus) return false;
      return true;
    });

    return {
      orders: [...filtered].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
      startStr,
      endStr,
    };
  }

  function sanitizeExcelCell(val) {
    const s = String(val ?? '');
    return /^[=+\-@]/.test(s) ? `'${s}` : s;
  }

  function exportHistoryExcel() {
    const f = state.historyFilter;
    if (f.period === 'custom' && f.startDate > f.endDate) {
      setBanner('error', '시작일이 종료일보다 늦을 수 없습니다.');
      return;
    }

    const { orders, startStr, endStr } = getFilteredHistoryOrders();
    if (orders.length === 0) {
      setBanner('error', '내보낼 주문 내역이 없습니다.');
      return;
    }

    const items = state.db.orderItems || [];
    const orderRows = orders.map((o) => ({
      주문번호: sanitizeExcelCell(`#${o.orderNumber}`),
      테이블: sanitizeExcelCell(`${o.tableNumber}번`),
      주문시각: C.formatDateTime(o.createdAt),
      금액: Number(o.totalAmount) || 0,
      제조상태: C.ORDER_STATUS_LABEL[o.status] || o.status,
      결제상태: C.PAYMENT_STATUS_LABEL[o.paymentStatus] || o.paymentStatus,
      결제확인시각: C.formatDateTime(o.paidAt),
      제조시작시각: C.formatDateTime(o.startedAt),
      수령완료시각: C.formatDateTime(o.collectedAt),
      취소사유: sanitizeExcelCell(o.cancelReason || ''),
    }));

    const detailRows = [];
    const menuAgg = {};
    orders.forEach((o) => {
      const oItems = items.filter((it) => it.orderId === o.id);
      oItems.forEach((it) => {
        const extraSum = (it.selectedOptions || []).reduce((acc, op) => acc + (Number(op.extraPrice) || 0), 0);
        detailRows.push({
          주문번호: sanitizeExcelCell(`#${o.orderNumber}`),
          메뉴명: sanitizeExcelCell(it.menuName),
          옵션: sanitizeExcelCell((it.selectedOptions || []).map((op) => op.choiceName).join(', ') || '기본'),
          단가: Number(it.unitPrice) || 0,
          추가금: extraSum,
          수량: Number(it.quantity) || 0,
          소계: Number(it.subtotal) || 0,
        });
        if (o.status !== 'cancelled') {
          menuAgg[it.menuName] = (menuAgg[it.menuName] || 0) + (Number(it.quantity) || 0);
        }
      });
    });

    const totalOrderAmt = orders.reduce((s, o) => s + (o.status !== 'cancelled' ? o.totalAmount : 0), 0);
    const totalPaidAmt = orders.reduce((s, o) => s + (o.paymentStatus === 'paid' ? o.totalAmount : 0), 0);
    const totalRefundAmt = orders.reduce((s, o) => s + (o.paymentStatus === 'refunded' ? o.totalAmount : 0), 0);
    const cancelCount = orders.filter((o) => o.status === 'cancelled').length;

    const statRows = [
      { 항목: '총 주문 건수', 값: orders.length },
      { 항목: '취소 건수', 값: cancelCount },
      { 항목: '주문 총액(취소 제외)', 값: totalOrderAmt },
      { 항목: '결제 확인액(POS 대사 전)', 값: totalPaidAmt },
      { 항목: '환불 확인액', 값: totalRefundAmt },
      ...Object.entries(menuAgg).map(([name, qty]) => ({ 항목: `메뉴 수량 - ${sanitizeExcelCell(name)}`, 값: qty })),
    ];

    const fnameDateStart = (startStr === '1970-01-01' ? C.getSeoulDateString() : startStr).replace(/-/g, '');
    const fnameDateEnd = (endStr === '2999-12-31' ? C.getSeoulDateString() : endStr).replace(/-/g, '');
    const filename = `우리동네카페_주문내역_${fnameDateStart}-${fnameDateEnd}.xlsx`;

    if (global.XLSX) {
      const wb = global.XLSX.utils.book_new();
      global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.json_to_sheet(orderRows), '주문 목록');
      global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.json_to_sheet(detailRows), '메뉴 상세');
      global.XLSX.utils.book_append_sheet(wb, global.XLSX.utils.json_to_sheet(statRows), '기간별 통계');
      global.XLSX.writeFile(wb, filename);
      setBanner('success', `${filename} 파일이 다운로드되었습니다.`);
    } else {
      // 오프라인 폴백: UTF-8 BOM CSV
      const headers = Object.keys(orderRows[0]);
      const csv = [
        headers.join(','),
        ...orderRows.map((r) => headers.map((h) => `"${String(r[h]).replace(/"/g, '""')}"`).join(',')),
      ].join('\n');
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename.replace('.xlsx', '.csv');
      a.click();
      setBanner('success', '오프라인 상태로 CSV 파일로 다운로드되었습니다.');
    }
  }

  function renderT06() {
    if (state.user.role !== 'admin') {
      return '<div class="panel">관리자 전용 화면입니다.</div>';
    }
    const f = state.historyFilter;
    const { orders } = getFilteredHistoryOrders();
    const orderTotal = orders.reduce((s, o) => s + (o.status !== 'cancelled' ? o.totalAmount : 0), 0);
    const paidTotal = orders.reduce((s, o) => s + (o.paymentStatus === 'paid' ? o.totalAmount : 0), 0);

    return `
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">주문 이력 및 Excel 내보내기</h2>
          <button id="btn-export-xlsx" class="btn btn-primary" type="button">Excel 다운로드 (.xlsx)</button>
        </div>

        <div class="form-grid" style="margin-bottom:16px;">
          <div class="field">
            <label>기간</label>
            <select id="hist-period" class="input">
              <option value="today" ${f.period === 'today' ? 'selected' : ''}>오늘</option>
              <option value="last_7" ${f.period === 'last_7' ? 'selected' : ''}>최근 7일</option>
              <option value="this_month" ${f.period === 'this_month' ? 'selected' : ''}>이번 달</option>
              <option value="all" ${f.period === 'all' ? 'selected' : ''}>전체</option>
              <option value="custom" ${f.period === 'custom' ? 'selected' : ''}>직접 설정</option>
            </select>
          </div>
          ${
            f.period === 'custom'
              ? `
            <div class="field">
              <label>시작일</label>
              <input id="hist-start" class="input" type="date" value="${escapeHtml(f.startDate)}" />
            </div>
            <div class="field">
              <label>종료일</label>
              <input id="hist-end" class="input" type="date" value="${escapeHtml(f.endDate)}" />
            </div>`
              : ''
          }
          <div class="field">
            <label>테이블</label>
            <select id="hist-table" class="input">
              <option value="all">전체 테이블</option>
              ${(state.db.tables || [])
                .map(
                  (t) =>
                    `<option value="${escapeHtml(t.id)}" ${f.tableId === t.id ? 'selected' : ''}>${escapeHtml(t.tableNumber)}번</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="field">
            <label>결제 상태</label>
            <select id="hist-pay" class="input">
              <option value="all">전체</option>
              <option value="unpaid" ${f.paymentStatus === 'unpaid' ? 'selected' : ''}>결제 대기</option>
              <option value="paid" ${f.paymentStatus === 'paid' ? 'selected' : ''}>결제 완료</option>
              <option value="refunded" ${f.paymentStatus === 'refunded' ? 'selected' : ''}>환불 확인</option>
            </select>
          </div>
        </div>

        <div class="summary-strip">
          <div class="stat-card"><div class="stat-label">조회 주문 수</div><div class="stat-value">${orders.length}건</div></div>
          <div class="stat-card"><div class="stat-label">주문 총액 (취소 제외)</div><div class="stat-value">${C.formatKRW(orderTotal)}</div></div>
          <div class="stat-card"><div class="stat-label">결제 확인액</div><div class="stat-value" style="color:var(--accent);">${C.formatKRW(paidTotal)}</div></div>
          <div class="stat-card"><div class="stat-label">취소 건수</div><div class="stat-value" style="color:var(--danger);">${orders.filter((o) => o.status === 'cancelled').length}건</div></div>
        </div>

        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>주문번호</th>
                <th>테이블</th>
                <th>주문시각</th>
                <th>금액</th>
                <th>제조상태</th>
                <th>결제상태</th>
                <th>상세</th>
              </tr>
            </thead>
            <tbody>
              ${
                orders.length === 0
                  ? '<tr><td colspan="7" style="text-align:center; padding:30px; color:var(--text-muted);">조건에 맞는 주문이 없습니다.</td></tr>'
                  : orders
                      .map(
                        (o) => `
                  <tr>
                    <td><strong>#${escapeHtml(o.orderNumber)}</strong></td>
                    <td>${escapeHtml(o.tableNumber)}번</td>
                    <td>${C.formatDateTime(o.createdAt)}</td>
                    <td><strong>${C.formatKRW(o.totalAmount)}</strong></td>
                    <td>${C.ORDER_STATUS_LABEL[o.status] || o.status}</td>
                    <td>${C.PAYMENT_STATUS_LABEL[o.paymentStatus] || o.paymentStatus}</td>
                    <td><button class="btn btn-outline" data-detail="${escapeHtml(o.id)}" type="button">보기</button></td>
                  </tr>
                `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // ==================== T07 설정 ====================
  function renderT07() {
    const isAdmin = state.user.role === 'admin';
    const settings = state.db.settings;
    const logs = [...(state.db.auditLogs || [])].reverse().slice(0, 20);

    return `
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">운영 및 알림 설정</h2>
        </div>
        <div class="form-grid">
          <div class="field">
            <label>영업 상태</label>
            <select id="set-is-open" class="input" ${!isAdmin ? 'disabled' : ''}>
              <option value="1" ${settings.openingHours.isOpen ? 'selected' : ''}>영업 중 (손님 주문 허용)</option>
              <option value="0" ${!settings.openingHours.isOpen ? 'selected' : ''}>영업 종료 (신규 주문 차단)</option>
            </select>
          </div>
          <div class="field">
            <label>오픈 시각</label>
            <input id="set-open-time" class="input" type="time" value="${escapeHtml(settings.openingHours.open)}" ${!isAdmin ? 'disabled' : ''} />
          </div>
          <div class="field">
            <label>마감 시각</label>
            <input id="set-close-time" class="input" type="time" value="${escapeHtml(settings.openingHours.close)}" ${!isAdmin ? 'disabled' : ''} />
          </div>
          <div class="field">
            <label>메뉴당 최대 수량</label>
            <input id="set-max-qty" class="input" type="number" min="1" max="50" value="${settings.maxQuantity}" ${!isAdmin ? 'disabled' : ''} />
          </div>
        </div>
        <div style="display:flex; gap:10px; margin-top:16px; flex-wrap:wrap;">
          ${isAdmin ? '<button id="btn-save-settings" class="btn btn-primary" type="button">설정 저장</button>' : ''}
          <button id="btn-test-sound" class="btn btn-outline" type="button">알림음 테스트</button>
          ${isAdmin ? '<button id="btn-reset-demo" class="btn btn-danger-outline" type="button">미리보기 데이터 초기화</button>' : ''}
        </div>
      </div>

      ${
        isAdmin
          ? `<div class="panel">
              <div class="panel-head"><h2 class="panel-title">최근 감사 로그 (Audit Logs)</h2></div>
              <div class="data-table-wrap">
                <table class="data-table">
                  <thead><tr><th>시각</th><th>행위자</th><th>작업</th><th>상세</th></tr></thead>
                  <tbody>
                    ${
                      logs.length === 0
                        ? '<tr><td colspan="4" style="color:var(--text-muted); text-align:center;">기록된 로그가 없습니다.</td></tr>'
                        : logs
                            .map(
                              (l) =>
                                `<tr><td>${C.formatDateTime(l.createdAt)}</td><td>${escapeHtml(l.actorId)}</td><td>${escapeHtml(l.action)}</td><td>${escapeHtml(JSON.stringify(l.changeSummary))}</td></tr>`
                            )
                            .join('')
                    }
                  </tbody>
                </table>
              </div>
            </div>`
          : ''
      }
    `;
  }

  // ==================== T08 관리자 대시보드 ====================
  function renderT08() {
    if (state.user.role !== 'admin') return '<div class="panel">관리자 전용 화면입니다.</div>';

    const todayStr = C.getSeoulDateString();
    const orders = state.db.orders || [];
    const todayOrders = orders.filter((o) => C.getSeoulDateString(o.createdAt) === todayStr);
    const items = state.db.orderItems || [];

    const validOrders = todayOrders.filter((o) => o.status !== 'cancelled');
    const orderTotal = validOrders.reduce((s, o) => s + o.totalAmount, 0);
    const paidTotal = todayOrders.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + o.totalAmount, 0);
    const refundTotal = todayOrders.filter((o) => o.paymentStatus === 'refunded').reduce((s, o) => s + o.totalAmount, 0);
    const activeTables = (state.db.tables || []).filter((t) => t.active !== false);
    const openTables = activeTables.filter((t) => t.currentSessionId).length;

    const popularMap = {};
    validOrders.forEach((o) => {
      items
        .filter((it) => it.orderId === o.id)
        .forEach((it) => {
          popularMap[it.menuName] = (popularMap[it.menuName] || 0) + it.quantity;
        });
    });
    const popularList = Object.entries(popularMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxQty = popularList.length > 0 ? popularList[0][1] : 1;

    return `
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">오늘의 매장 대시보드 (${todayStr})</h2>
          <button id="btn-dash-go-history" class="btn btn-outline" type="button">주문 이력 · Excel →</button>
        </div>

        <div class="summary-strip">
          <div class="stat-card"><div class="stat-label">오늘 주문 수</div><div class="stat-value">${todayOrders.length}건</div></div>
          <div class="stat-card"><div class="stat-label">이용 중 테이블</div><div class="stat-value">${openTables} / ${activeTables.length}</div></div>
          <div class="stat-card"><div class="stat-label">주문 총액 (취소 제외)</div><div class="stat-value">${C.formatKRW(orderTotal)}</div></div>
          <div class="stat-card"><div class="stat-label">결제 확인액 (POS 대사 전)</div><div class="stat-value" style="color:var(--accent);">${C.formatKRW(paidTotal)}</div></div>
        </div>

        <div class="order-meta" style="margin-bottom:16px;">
          ※ 취소 ${todayOrders.filter((o) => o.status === 'cancelled').length}건 · 환불 확인액 ${C.formatKRW(refundTotal)} (주문일 기준 집계, 실제 매출은 카운터 POS 대사 후 확정)
        </div>

        <h3 style="margin:16px 0 12px; font-size:16px;">오늘의 인기 메뉴 TOP 5</h3>
        ${
          popularList.length === 0
            ? '<p style="color:var(--text-muted);">오늘 주문된 메뉴가 없습니다.</p>'
            : popularList
                .map(
                  ([name, qty]) => `
              <div class="bar-row">
                <div style="width:140px; font-weight:700;">${escapeHtml(name)}</div>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.round((qty / maxQty) * 100)}%;"></div></div>
                <div style="width:60px; text-align:right; font-weight:700;">${qty}잔</div>
              </div>
            `
                )
                .join('')
        }
      </div>
    `;
  }

  // ==================== 모달 (T03 주문 상세 / T04 메뉴 편집) ====================
  function renderModal() {
    if (!state.modal) return '';

    if (state.modal.type === 'orderDetail') {
      const o = (state.db.orders || []).find((ord) => ord.id === state.modal.orderId);
      if (!o) return '';
      const oItems = (state.db.orderItems || []).filter((it) => it.orderId === o.id);
      const logs = (state.db.orderStatusLogs || []).filter((l) => l.orderId === o.id);
      const isAdmin = state.user.role === 'admin';

      return `
        <div class="modal-backdrop" id="modal-backdrop">
          <div class="modal-box">
            <div class="modal-head">
              <h2 style="margin:0;">주문 상세 #${escapeHtml(o.orderNumber)} (${escapeHtml(o.tableNumber)}번)</h2>
              <button id="btn-close-modal" class="btn btn-outline" type="button">닫기</button>
            </div>
            <p class="order-meta">주문 ID: ${escapeHtml(o.id)} · 버전: v${o.version}</p>
            <table class="data-table" style="margin-bottom:16px;">
              <thead><tr><th>메뉴</th><th>옵션</th><th>수량</th><th>소계</th></tr></thead>
              <tbody>
                ${oItems
                  .map(
                    (it) =>
                      `<tr><td>${escapeHtml(it.menuName)}</td><td>${escapeHtml((it.selectedOptions || []).map((op) => op.choiceName).join(', ') || '기본')}</td><td>${it.quantity}</td><td>${C.formatKRW(it.subtotal)}</td></tr>`
                  )
                  .join('')}
              </tbody>
            </table>

            <div style="display:flex; justify-content:space-between; font-weight:800; font-size:17px; margin-bottom:16px;">
              <span>총액: ${C.formatKRW(o.totalAmount)}</span>
              <span>결제: ${C.PAYMENT_STATUS_LABEL[o.paymentStatus]} / 제조: ${C.ORDER_STATUS_LABEL[o.status]}</span>
            </div>

            ${
              o.status !== 'cancelled' && (o.status !== 'collected' || isAdmin)
                ? `<div class="panel" style="background:#FFF8F8; border-color:#F5C2C2;">
                    <div class="field" style="margin-bottom:10px;">
                      <label>주문 취소 사유 (필수)</label>
                      <input id="input-cancel-reason" class="input" type="text" placeholder="예: 손님 요청, 재료 소진 등" />
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                      <button id="btn-do-cancel" class="btn btn-danger" type="button">주문 취소 처리</button>
                      ${
                        isAdmin && o.paymentStatus === 'paid'
                          ? '<button id="btn-do-refund" class="btn btn-outline" type="button">외부 환불 확인 기록</button>'
                          : ''
                      }
                    </div>
                  </div>`
                : ''
            }

            ${
              isAdmin && o.status === 'cancelled' && o.paymentStatus === 'paid'
                ? `<div style="margin-bottom:14px;">
                    <button id="btn-do-refund" class="btn btn-warning" type="button">외부 환불 확인 기록</button>
                  </div>`
                : ''
            }

            <h4 style="margin:12px 0 8px;">상태 변경 이력</h4>
            <ul style="margin:0; padding-left:18px; font-size:13px; color:var(--text-muted);">
              ${logs
                .map(
                  (l) =>
                    `<li>${C.formatDateTime(l.changedAt)} · [${escapeHtml(l.kind)}] ${escapeHtml(l.previousStatus)} → <strong>${escapeHtml(l.newStatus)}</strong> (${escapeHtml(l.changedBy)})${l.reason ? ` - ${escapeHtml(l.reason)}` : ''}</li>`
                )
                .join('')}
            </ul>
          </div>
        </div>
      `;
    }

    if (state.modal.type === 'menuEdit') {
      const m = state.modal.menu || {
        name: '',
        categoryId: 'cat_coffee',
        price: 4000,
        description: '',
        photoUrl: '../assets/images/americano.svg',
        isSoldOut: false,
        active: true,
        sortOrder: (state.db.menus || []).length + 1,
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
      };

      const presets = [
        ['../assets/images/americano.svg', '아메리카노'],
        ['../assets/images/latte.svg', '카페라떼'],
        ['../assets/images/einspanner.svg', '아인슈페너'],
        ['../assets/images/matcha-latte.svg', '말차라떼'],
        ['../assets/images/strawberry-ade.svg', '딸기에이드'],
        ['../assets/images/earl-grey.svg', '얼그레이 티'],
        ['../assets/images/tiramisu.svg', '티라미수'],
        ['../assets/images/croissant.svg', '크루아상'],
      ];

      return `
        <div class="modal-backdrop" id="modal-backdrop">
          <div class="modal-box">
            <div class="modal-head">
              <h2 style="margin:0;">${m.id ? '메뉴 수정' : '새 메뉴 추가'}</h2>
              <button id="btn-close-modal" class="btn btn-outline" type="button">닫기</button>
            </div>
            <form id="form-menu-edit" class="form-grid">
              <div class="field">
                <label>메뉴명 *</label>
                <input id="m-name" class="input" type="text" value="${escapeHtml(m.name)}" required />
              </div>
              <div class="field">
                <label>카테고리</label>
                <select id="m-cat" class="input">
                  ${(state.db.categories || [])
                    .map(
                      (c) => `<option value="${escapeHtml(c.id)}" ${m.categoryId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="field">
                <label>가격 (원, 정수) *</label>
                <input id="m-price" class="input" type="number" min="0" step="100" value="${m.price}" required />
              </div>
              <div class="field">
                <label>정렬 순서</label>
                <input id="m-sort" class="input" type="number" min="1" value="${m.sortOrder}" />
              </div>
              <div class="field" style="grid-column: 1 / -1;">
                <label>설명</label>
                <input id="m-desc" class="input" type="text" value="${escapeHtml(m.description)}" />
              </div>
              <div class="field">
                <label>기본 이미지 선택</label>
                <select id="m-photo" class="input">
                  ${presets.map(([url, label]) => `<option value="${url}" ${m.photoUrl === url ? 'selected' : ''}>${label}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>판매 활성 여부</label>
                <select id="m-active" class="input">
                  <option value="1" ${m.active ? 'selected' : ''}>활성 (메뉴판 노출)</option>
                  <option value="0" ${!m.active ? 'selected' : ''}>비활성 (숨김)</option>
                </select>
              </div>
              <div style="grid-column: 1 / -1; display:flex; justify-content:flex-end; gap:10px; margin-top:8px;">
                <button class="btn btn-primary" type="submit">저장하기</button>
              </div>
            </form>
          </div>
        </div>
      `;
    }

    return '';
  }

  // ==================== 전체 렌더링 및 이벤트 바인딩 ====================
  function render() {
    if (!state.user) {
      renderLogin();
      return;
    }

    const isAdmin = state.user.role === 'admin';
    const navItems = [
      ['T02', '실시간 주문'],
      ...(isAdmin ? [['T08', '대시보드']] : []),
      ['T04', '메뉴 관리'],
      ['T05', '테이블 관리'],
      ...(isAdmin ? [['T06', '주문 이력 · Excel']] : []),
      ['T07', '설정'],
    ];

    let content = '';
    if (state.route === 'T02') content = renderT02();
    else if (state.route === 'T04') content = renderT04();
    else if (state.route === 'T05') content = renderT05();
    else if (state.route === 'T06') content = renderT06();
    else if (state.route === 'T07') content = renderT07();
    else if (state.route === 'T08') content = renderT08();

    const isOpen = state.db.settings?.openingHours?.isOpen;

    root.innerHTML = `
      <div class="owner-layout">
        <header class="topbar">
          <div class="topbar-left">
            <span class="topbar-brand">OUR TABLE 관리</span>
            <span class="pill ${isOpen ? 'pill-green' : 'pill-red'}">${isOpen ? '영업 중' : '영업 종료'}</span>
            <span class="pill pill-blue">실시간 연결됨 (미리보기)</span>
          </div>
          <div class="topbar-right">
            <button id="btn-sound-toggle" class="btn ${state.soundActive ? 'btn-primary' : 'btn-outline'}" type="button">
              ${state.soundActive ? '🔔 알림음 켜짐' : '🔕 알림음 활성화'}
            </button>
            <span class="pill pill-gray">${escapeHtml(state.user.displayName)} (${isAdmin ? '관리자' : '직원'})</span>
            <button id="btn-logout" class="btn btn-outline" type="button">로그아웃</button>
          </div>
        </header>

        <div class="body-grid">
          <nav class="sidebar" aria-label="주인장 메뉴">
            ${navItems
              .map(
                ([id, label]) =>
                  `<button class="nav-item ${state.route === id ? 'active' : ''}" data-route="${id}" type="button">${label}</button>`
              )
              .join('')}
          </nav>

          <main class="workspace">
            ${state.banner.text ? `<div class="alert-banner alert-${state.banner.type === 'error' ? 'error' : 'success'}">${escapeHtml(state.banner.text)}</div>` : ''}
            ${content}
          </main>
        </div>
      </div>
      ${renderModal()}
    `;

    bindEvents();
  }

  function bindEvents() {
    document.getElementById('btn-logout').addEventListener('click', async () => {
      await Api.logoutOwner();
      state.user = null;
      clearBanner();
      render();
    });

    document.getElementById('btn-sound-toggle').addEventListener('click', () => {
      state.soundActive = !state.soundActive;
      if (state.soundActive) playChime();
      render();
    });

    root.querySelectorAll('[data-route]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearBanner();
        state.route = btn.dataset.route;
        render();
      });
    });

    // T02 필터 및 액션
    root.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.orderFilter = btn.dataset.filter;
        render();
      });
    });

    root.querySelectorAll('[data-pay]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await Api.confirmPayment(state.user, btn.dataset.pay, Number(btn.dataset.ver));
          setBanner('success', '카운터 결제가 확인되었습니다.');
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    });

    root.querySelectorAll('[data-status]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await Api.updateOrderStatus(state.user, btn.dataset.status, btn.dataset.next, Number(btn.dataset.ver));
          clearBanner();
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    });

    root.querySelectorAll('[data-detail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.modal = { type: 'orderDetail', orderId: btn.dataset.detail };
        render();
      });
    });

    // T04 메뉴 관리
    root.querySelectorAll('[data-mcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.menuCategoryFilter = btn.dataset.mcat;
        render();
      });
    });

    root.querySelectorAll('[data-toggle-soldout]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await Api.toggleMenuSoldOut(state.user, btn.dataset.toggleSoldout, btn.dataset.val === '1');
          clearBanner();
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    });

    const btnAddMenu = document.getElementById('btn-add-menu');
    if (btnAddMenu) {
      btnAddMenu.addEventListener('click', () => {
        state.modal = { type: 'menuEdit', menu: null };
        render();
      });
    }

    root.querySelectorAll('[data-edit-menu]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const menu = (state.db.menus || []).find((m) => m.id === btn.dataset.editMenu);
        if (menu) {
          state.modal = { type: 'menuEdit', menu };
          render();
        }
      });
    });

    root.querySelectorAll('[data-delete-menu]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const name = btn.dataset.menuName;
        if (!global.confirm(`'${name}' 메뉴를 삭제하시겠습니까?\n(손님 메뉴판에서 즉시 사라지며, 기존 주문 내역은 보존됩니다.)`)) {
          return;
        }
        try {
          await Api.deleteMenu(state.user, btn.dataset.deleteMenu);
          setBanner('success', `'${name}' 메뉴가 삭제되었습니다.`);
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    });

    // T05 테이블 관리
    root.querySelectorAll('[data-sess-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const action = btn.dataset.sessAction;
        const tableId = btn.dataset.table;
        let reason = '';
        if (action === 'force_close') {
          reason = global.prompt('예외 강제 종료 사유를 입력해 주세요:') || '';
          if (!reason.trim()) return;
        }
        try {
          await Api.manageSession(state.user, tableId, action, reason);
          setBanner('success', '테이블 세션 상태가 변경되었습니다.');
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    });

    root.querySelectorAll('[data-reset-device]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const updated = await Api.resetTableDevice(state.user, btn.dataset.resetDevice);
          setBanner('success', `${updated.tableNumber}번 테이블 새 등록 코드: ${updated.registrationCode}`);
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    });

    const formAddTable = document.getElementById('form-add-table');
    if (formAddTable) {
      formAddTable.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('input-new-table-num');
        try {
          const created = await Api.addTable(state.user, input.value);
          setBanner('success', `${created.tableNumber}번 테이블이 추가되었습니다. (등록 코드: ${created.registrationCode})`);
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    }

    root.querySelectorAll('[data-delete-table]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const num = btn.dataset.tableNum;
        if (!global.confirm(`${num}번 테이블을 삭제하시겠습니까?\n(기존 주문 이력은 보존되며, 등록된 기기 연결은 해제됩니다.)`)) {
          return;
        }
        try {
          await Api.deleteTable(state.user, btn.dataset.deleteTable);
          setBanner('success', `${num}번 테이블이 삭제되었습니다.`);
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    });

    // T06 이력 & Excel
    const histPeriod = document.getElementById('hist-period');
    if (histPeriod) {
      histPeriod.addEventListener('change', (e) => {
        state.historyFilter.period = e.target.value;
        render();
      });
      const histStart = document.getElementById('hist-start');
      const histEnd = document.getElementById('hist-end');
      if (histStart) histStart.addEventListener('change', (e) => { state.historyFilter.startDate = e.target.value; render(); });
      if (histEnd) histEnd.addEventListener('change', (e) => { state.historyFilter.endDate = e.target.value; render(); });
      document.getElementById('hist-table').addEventListener('change', (e) => { state.historyFilter.tableId = e.target.value; render(); });
      document.getElementById('hist-pay').addEventListener('change', (e) => { state.historyFilter.paymentStatus = e.target.value; render(); });
      document.getElementById('btn-export-xlsx').addEventListener('click', exportHistoryExcel);
    }

    // T07 설정
    const btnSaveSet = document.getElementById('btn-save-settings');
    if (btnSaveSet) {
      btnSaveSet.addEventListener('click', async () => {
        try {
          await Api.updateSettings(state.user, {
            openingHours: {
              isOpen: document.getElementById('set-is-open').value === '1',
              open: document.getElementById('set-open-time').value,
              close: document.getElementById('set-close-time').value,
            },
            maxQuantity: Number(document.getElementById('set-max-qty').value) || 10,
          });
          setBanner('success', '설정이 저장되었습니다.');
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    }

    const btnTestSound = document.getElementById('btn-test-sound');
    if (btnTestSound) btnTestSound.addEventListener('click', playChime);

    const btnResetDemo = document.getElementById('btn-reset-demo');
    if (btnResetDemo) {
      btnResetDemo.addEventListener('click', async () => {
        if (!global.confirm('미리보기 데이터를 초기 상태로 되돌리시겠습니까?')) return;
        await Api.resetDemoDatabase();
        setBanner('success', '초기 데이터로 복원되었습니다.');
      });
    }

    // T08 대시보드 링크
    const btnDashHist = document.getElementById('btn-dash-go-history');
    if (btnDashHist) {
      btnDashHist.addEventListener('click', () => {
        state.route = 'T06';
        render();
      });
    }

    // 모달 이벤트
    const btnCloseModal = document.getElementById('btn-close-modal');
    if (btnCloseModal) {
      btnCloseModal.addEventListener('click', () => {
        state.modal = null;
        render();
      });
    }

    const btnCancel = document.getElementById('btn-do-cancel');
    if (btnCancel && state.modal?.type === 'orderDetail') {
      btnCancel.addEventListener('click', async () => {
        const ord = (state.db.orders || []).find((o) => o.id === state.modal.orderId);
        const reason = document.getElementById('input-cancel-reason').value;
        try {
          await Api.cancelOrder(state.user, ord.id, reason, ord.version);
          state.modal = null;
          setBanner('success', '주문이 취소되었습니다.');
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    }

    const btnRefund = document.getElementById('btn-do-refund');
    if (btnRefund && state.modal?.type === 'orderDetail') {
      btnRefund.addEventListener('click', async () => {
        const ord = (state.db.orders || []).find((o) => o.id === state.modal.orderId);
        try {
          await Api.confirmRefund(state.user, ord.id, '카운터 외부 환불 확인', ord.version);
          state.modal = null;
          setBanner('success', '외부 환불 확인이 기록되었습니다.');
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    }

    const formMenu = document.getElementById('form-menu-edit');
    if (formMenu && state.modal?.type === 'menuEdit') {
      formMenu.addEventListener('submit', async (e) => {
        e.preventDefault();
        const base = state.modal.menu || {};
        try {
          await Api.saveMenu(state.user, {
            ...base,
            name: document.getElementById('m-name').value,
            categoryId: document.getElementById('m-cat').value,
            price: Number(document.getElementById('m-price').value),
            sortOrder: Number(document.getElementById('m-sort').value),
            description: document.getElementById('m-desc').value,
            photoUrl: document.getElementById('m-photo').value,
            active: document.getElementById('m-active').value === '1',
          });
          state.modal = null;
          setBanner('success', '메뉴가 저장되었습니다.');
        } catch (err) {
          setBanner('error', err.message);
        }
      });
    }
  }

  Api.subscribe((db) => {
    state.db = db;
    handleNewOrderNotification(db);
    render();
  });
})(window);
