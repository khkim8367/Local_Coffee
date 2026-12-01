/**
 * 우리동네 카페 (OUR TABLE) - 손님용 테이블 태블릿 앱 (A01~A05)
 */
(function (global) {
  'use strict';

  const C = global.OurTableConstants;
  const Api = global.OurTableApi;

  const state = {
    view: 'A01', // A01 | A02 | A03 | A04
    ctx: null, // { registered, table, session, orders, settings }
    categories: [],
    menus: [],
    selectedCategory: 'all',
    cart: [], // { cartId, menuId, version, menuName, unitPrice, optionIds, optionSummary, extraPrice, quantity }
    detail: {
      menu: null,
      optionIds: [],
      quantity: 1,
      editingCartId: null,
    },
    pendingRequestKey: null,
    submitting: false,
    alertMsg: '',
  };

  const els = {
    main: document.getElementById('main-view'),
    tableBadge: document.getElementById('table-badge'),
    btnBack: document.getElementById('btn-back-header'),
    btnOrderStatus: document.getElementById('btn-order-status'),
    orderCountBadge: document.getElementById('order-count-badge'),
    cartBar: document.getElementById('cart-bar'),
    cartSummaryText: document.getElementById('cart-summary-text'),
    btnGoConfirm: document.getElementById('btn-go-confirm'),
    globalAlert: document.getElementById('global-alert'),
  };

  function showAlert(msg) {
    state.alertMsg = msg || '';
    if (!state.alertMsg) {
      els.globalAlert.classList.add('hidden');
      els.globalAlert.textContent = '';
    } else {
      els.globalAlert.classList.remove('hidden');
      els.globalAlert.textContent = state.alertMsg;
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function newRequestKey() {
    return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function computeCartTotals() {
    let count = 0;
    let total = 0;
    state.cart.forEach((item) => {
      count += item.quantity;
      total += (item.unitPrice + item.extraPrice) * item.quantity;
    });
    return { count, total };
  }

  function updateChrome() {
    const ctx = state.ctx;
    if (ctx && ctx.registered && ctx.table) {
      els.tableBadge.textContent = `${ctx.table.tableNumber}번 테이블`;
    } else {
      els.tableBadge.textContent = '기기 미등록';
    }

    const activeOrders = ctx && ctx.orders ? ctx.orders : [];
    if (activeOrders.length > 0) {
      els.orderCountBadge.textContent = String(activeOrders.length);
      els.orderCountBadge.classList.remove('hidden');
    } else {
      els.orderCountBadge.classList.add('hidden');
    }

    const canOrder = Boolean(ctx && ctx.registered && ctx.session && ctx.settings?.openingHours?.isOpen);
    els.btnOrderStatus.classList.toggle('hidden', !ctx || !ctx.registered || !ctx.session);
    els.btnBack.classList.toggle('hidden', !canOrder || state.view === 'A01');

    if (canOrder && state.view === 'A01') {
      els.cartBar.classList.remove('hidden');
      const { count, total } = computeCartTotals();
      if (count === 0) {
        els.cartSummaryText.textContent = '메뉴를 선택해 장바구니에 담아주세요';
        els.btnGoConfirm.disabled = true;
      } else {
        els.cartSummaryText.textContent = `장바구니 ${count}개 · ${C.formatKRW(total)}`;
        els.btnGoConfirm.disabled = false;
      }
    } else {
      els.cartBar.classList.add('hidden');
    }
  }

  function openMenuDetail(menu, editingItem) {
    if (menu.isSoldOut) return;
    showAlert('');
    let initialOptionIds = [];
    let initialQty = 1;
    let editingCartId = null;

    if (editingItem) {
      initialOptionIds = [...editingItem.optionIds];
      initialQty = editingItem.quantity;
      editingCartId = editingItem.cartId;
    } else {
      (menu.optionGroups || []).forEach((grp) => {
        const activeChoices = (grp.choices || []).filter((ch) => ch.active !== false);
        if (grp.required && activeChoices.length > 0) {
          initialOptionIds.push(activeChoices[0].id);
        }
      });
    }

    state.detail = {
      menu,
      optionIds: initialOptionIds,
      quantity: initialQty,
      editingCartId,
    };
    state.view = 'A02';
    render();
  }

  function renderUnavailableState() {
    const ctx = state.ctx;
    if (!ctx || !ctx.registered) {
      els.main.innerHTML = `
        <section class="state-screen">
          <div class="state-icon" aria-hidden="true">📱</div>
          <h2>테이블 기기 등록이 필요합니다</h2>
          <p>카운터 직원에게 테이블 등록 코드를 요청해 입력해 주세요.</p>
          <form id="form-device-reg" class="reg-form">
            <input id="input-reg-code" class="reg-input" type="text" inputmode="numeric" placeholder="코드 4자리 (예: 1003)" maxlength="8" required />
            <button class="btn-primary" style="min-height:60px; font-size:20px;" type="submit">기기 등록</button>
          </form>
          <button id="btn-demo-connect-03" class="btn-demo-quick" type="button">
            미리보기: 03번 테이블로 바로 연결 (코드 1003)
          </button>
        </section>
      `;

      document.getElementById('form-device-reg').addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = document.getElementById('input-reg-code').value;
        try {
          await Api.registerDeviceByCode(code);
          showAlert('');
          await refreshAll();
        } catch (err) {
          showAlert(err.message);
        }
      });

      document.getElementById('btn-demo-connect-03').addEventListener('click', async () => {
        try {
          await Api.registerDeviceByCode('1003');
          showAlert('');
          await refreshAll();
        } catch (err) {
          showAlert(err.message);
        }
      });
      return true;
    }

    if (!ctx.session) {
      els.main.innerHTML = `
        <section class="state-screen">
          <div class="state-icon" aria-hidden="true">☕</div>
          <h2>${escapeHtml(ctx.table.tableNumber)}번 테이블 이용 대기 중</h2>
          <p>이전 이용이 종료되었거나 아직 테이블이 열리지 않았습니다.<br/>카운터 직원에게 테이블 시작을 요청해 주세요.</p>
          <button id="btn-refresh-session" class="btn-secondary" style="min-height:64px;" type="button">상태 다시 확인</button>
        </section>
      `;
      document.getElementById('btn-refresh-session').addEventListener('click', refreshAll);
      return true;
    }

    if (!ctx.settings?.openingHours?.isOpen) {
      els.main.innerHTML = `
        <section class="state-screen">
          <div class="state-icon" aria-hidden="true">🌙</div>
          <h2>현재 영업 준비 중입니다</h2>
          <p>영업 시간(${escapeHtml(ctx.settings.openingHours.open)} ~ ${escapeHtml(ctx.settings.openingHours.close)})에 다시 이용해 주세요.</p>
        </section>
      `;
      return true;
    }

    return false;
  }

  function renderA01() {
    const filtered = state.selectedCategory === 'all'
      ? state.menus
      : state.menus.filter((m) => m.categoryId === state.selectedCategory);

    const tabsHtml = [
      `<button class="cat-tab ${state.selectedCategory === 'all' ? 'active' : ''}" data-cat="all" type="button">전체</button>`,
      ...state.categories.map(
        (c) => `<button class="cat-tab ${state.selectedCategory === c.id ? 'active' : ''}" data-cat="${escapeHtml(c.id)}" type="button">${escapeHtml(c.name)}</button>`
      ),
    ].join('');

    const cardsHtml = filtered.length === 0
      ? `<div class="state-screen"><h2>등록된 메뉴가 없습니다</h2><p>다른 카테고리를 선택해 주세요.</p></div>`
      : `<div class="menu-grid">
          ${filtered
            .map(
              (m) => `
              <button class="menu-card ${m.isSoldOut ? 'sold-out' : ''}" data-menu-id="${escapeHtml(m.id)}" type="button" ${m.isSoldOut ? 'aria-disabled="true"' : ''}>
                <div class="menu-photo-wrap">
                  <img src="${escapeHtml(m.photoUrl)}" alt="${escapeHtml(m.name)}" loading="lazy" />
                  ${
                    m.isSoldOut
                      ? `<div class="sold-out-overlay">
                          <span class="sold-out-badge">품절</span>
                          <span class="sold-out-sub">선택 불가</span>
                        </div>`
                      : ''
                  }
                </div>
                <div class="menu-info">
                  <h3 class="menu-name">${escapeHtml(m.name)}</h3>
                  <p class="menu-price">${C.formatKRW(m.price)}</p>
                  ${m.description ? `<p class="menu-desc">${escapeHtml(m.description)}</p>` : ''}
                </div>
              </button>
            `
            )
            .join('')}
        </div>`;

    els.main.innerHTML = `
      <section aria-label="메뉴판">
        <div class="category-tabs">${tabsHtml}</div>
        ${cardsHtml}
      </section>
    `;

    els.main.querySelectorAll('.cat-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCategory = btn.dataset.cat;
        renderA01();
      });
    });

    els.main.querySelectorAll('.menu-card').forEach((card) => {
      card.addEventListener('click', () => {
        const menu = state.menus.find((m) => m.id === card.dataset.menuId);
        if (menu && !menu.isSoldOut) {
          openMenuDetail(menu, null);
        }
      });
    });
  }

  function renderA02() {
    const { menu, optionIds, quantity, editingCartId } = state.detail;
    if (!menu) {
      state.view = 'A01';
      render();
      return;
    }

    let extraSum = 0;
    const pickedLabels = [];
    (menu.optionGroups || []).forEach((grp) => {
      (grp.choices || []).forEach((ch) => {
        if (optionIds.includes(ch.id)) {
          extraSum += Number(ch.extraPrice) || 0;
          pickedLabels.push(ch.name + (ch.extraPrice > 0 ? ` (+${C.formatKRW(ch.extraPrice)})` : ''));
        }
      });
    });
    const subtotal = (menu.price + extraSum) * quantity;
    const maxQty = state.ctx?.settings?.maxQuantity || 10;

    const groupsHtml = (menu.optionGroups || [])
      .map((grp) => {
        const activeChoices = (grp.choices || []).filter((ch) => ch.active !== false);
        return `
          <div class="option-group">
            <div class="option-group-title">
              <span>${escapeHtml(grp.name)}</span>
              ${grp.required ? '<span class="req-tag">필수</span>' : ''}
            </div>
            <div class="option-choices">
              ${activeChoices
                .map((ch) => {
                  const selected = optionIds.includes(ch.id);
                  const extra = ch.extraPrice > 0 ? ` (+${C.formatKRW(ch.extraPrice)})` : '';
                  return `<button class="option-btn ${selected ? 'selected' : ''}" data-grp="${escapeHtml(grp.id)}" data-choice="${escapeHtml(ch.id)}" type="button">${escapeHtml(ch.name)}${extra}</button>`;
                })
                .join('')}
            </div>
          </div>
        `;
      })
      .join('');

    els.main.innerHTML = `
      <section class="detail-layout" aria-label="메뉴 상세">
        <div class="detail-photo-box">
          <img src="${escapeHtml(menu.photoUrl)}" alt="${escapeHtml(menu.name)}" />
        </div>
        <div>
          <h2 class="detail-title">${escapeHtml(menu.name)}</h2>
          <p class="detail-base-price">기본 ${C.formatKRW(menu.price)}</p>
          <p class="detail-desc">${escapeHtml(menu.description || '')}</p>

          ${groupsHtml}

          <div class="option-group">
            <div class="option-group-title">수량</div>
            <div class="qty-row">
              <button id="btn-qty-minus" class="qty-btn" type="button" aria-label="수량 감소" ${quantity <= 1 ? 'disabled' : ''}>−</button>
              <span class="qty-value">${quantity}</span>
              <button id="btn-qty-plus" class="qty-btn" type="button" aria-label="수량 증가" ${quantity >= maxQty ? 'disabled' : ''}>+</button>
            </div>
          </div>

          <div class="detail-footer">
            <div class="detail-subtotal">소계 ${C.formatKRW(subtotal)}</div>
            <button id="btn-add-cart" class="btn-primary" type="button">
              ${editingCartId ? '옵션 수정 완료' : '장바구니 담기'}
            </button>
          </div>
        </div>
      </section>
    `;

    els.main.querySelectorAll('.option-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const grpId = btn.dataset.grp;
        const choiceId = btn.dataset.choice;
        const grp = (menu.optionGroups || []).find((g) => g.id === grpId);
        if (!grp) return;

        const grpChoiceIds = (grp.choices || []).map((c) => c.id);
        let next = [...state.detail.optionIds];

        if (grp.max === 1) {
          next = next.filter((id) => !grpChoiceIds.includes(id));
          next.push(choiceId);
        } else {
          if (next.includes(choiceId)) {
            next = next.filter((id) => id !== choiceId);
          } else {
            const currentInGrp = next.filter((id) => grpChoiceIds.includes(id));
            if (grp.max && currentInGrp.length >= grp.max) {
              showAlert(`'${grp.name}'은 최대 ${grp.max}개까지 선택할 수 있습니다.`);
              return;
            }
            next.push(choiceId);
          }
        }
        showAlert('');
        state.detail.optionIds = next;
        renderA02();
      });
    });

    document.getElementById('btn-qty-minus').addEventListener('click', () => {
      if (state.detail.quantity > 1) {
        state.detail.quantity -= 1;
        renderA02();
      }
    });

    document.getElementById('btn-qty-plus').addEventListener('click', () => {
      if (state.detail.quantity < maxQty) {
        state.detail.quantity += 1;
        renderA02();
      }
    });

    document.getElementById('btn-add-cart').addEventListener('click', () => {
      // 필수 옵션 확인
      for (const grp of menu.optionGroups || []) {
        const grpChoiceIds = (grp.choices || []).map((c) => c.id);
        const pickedCount = state.detail.optionIds.filter((id) => grpChoiceIds.includes(id)).length;
        if (grp.required && pickedCount < (grp.min || 1)) {
          showAlert(`필수 옵션(${grp.name})을 선택해 주세요.`);
          return;
        }
      }

      const cartItem = {
        cartId: editingCartId || `cart_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        menuId: menu.id,
        version: menu.version,
        menuName: menu.name,
        unitPrice: menu.price,
        optionIds: [...state.detail.optionIds],
        optionSummary: pickedLabels.join(', ') || '기본',
        extraPrice: extraSum,
        quantity: state.detail.quantity,
      };

      if (editingCartId) {
        const idx = state.cart.findIndex((c) => c.cartId === editingCartId);
        if (idx >= 0) state.cart[idx] = cartItem;
        state.view = 'A03';
      } else {
        state.cart.push(cartItem);
        state.view = 'A01';
      }
      state.pendingRequestKey = newRequestKey();
      showAlert('');
      render();
    });
  }

  function renderA03() {
    const { total } = computeCartTotals();

    const itemsHtml = state.cart.length === 0
      ? `<div class="state-screen" style="margin:20px auto;">
          <h2>장바구니가 비어 있습니다</h2>
          <p>메뉴판에서 원하시는 음료를 담아주세요.</p>
          <button id="btn-empty-go-menu" class="btn-primary" type="button">메뉴 보러 가기</button>
        </div>`
      : `
        <div class="cart-list">
          ${state.cart
            .map(
              (item) => `
              <div class="cart-item-row">
                <div class="cart-item-main">
                  <div class="cart-item-name">${escapeHtml(item.menuName)} × ${item.quantity}</div>
                  <div class="cart-item-opts">${escapeHtml(item.optionSummary)}</div>
                </div>
                <div class="cart-item-price">${C.formatKRW((item.unitPrice + item.extraPrice) * item.quantity)}</div>
                <div class="cart-item-actions">
                  <button class="btn-sm-action" data-edit="${escapeHtml(item.cartId)}" type="button">수정</button>
                  <button class="btn-sm-action btn-sm-danger" data-del="${escapeHtml(item.cartId)}" type="button">삭제</button>
                </div>
              </div>
            `
            )
            .join('')}
        </div>

        <div class="confirm-total-box">
          <span class="confirm-total-label">총 결제 예정 금액</span>
          <span class="confirm-total-amount">${C.formatKRW(total)}</span>
        </div>

        <div class="payment-notice">
          <span aria-hidden="true">💳</span>
          <span>주문 확정 후 카운터에서 결제해 주세요. 결제 확인 후 음료를 만들어 드립니다.</span>
        </div>

        <div class="confirm-actions">
          <button id="btn-more-menu" class="btn-secondary" type="button">메뉴 더 고르기</button>
          <button id="btn-submit-order" class="btn-primary" type="button" ${state.submitting ? 'disabled' : ''}>
            ${state.submitting ? '주문 전송 중...' : '주문 확정'}
          </button>
        </div>
      `;

    els.main.innerHTML = `
      <section class="confirm-card" aria-label="주문 확인">
        <h2 class="section-heading">주문 확인</h2>
        ${itemsHtml}
      </section>
    `;

    const emptyBtn = document.getElementById('btn-empty-go-menu');
    if (emptyBtn) {
      emptyBtn.addEventListener('click', () => {
        state.view = 'A01';
        render();
      });
      return;
    }

    els.main.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = state.cart.find((c) => c.cartId === btn.dataset.edit);
        if (!item) return;
        const menu = state.menus.find((m) => m.id === item.menuId);
        if (menu) openMenuDetail(menu, item);
      });
    });

    els.main.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.cart = state.cart.filter((c) => c.cartId !== btn.dataset.del);
        state.pendingRequestKey = newRequestKey();
        render();
      });
    });

    document.getElementById('btn-more-menu').addEventListener('click', () => {
      state.view = 'A01';
      render();
    });

    document.getElementById('btn-submit-order').addEventListener('click', handleOrderSubmit);
  }

  async function handleOrderSubmit() {
    if (state.submitting || state.cart.length === 0) return;
    if (!state.pendingRequestKey) state.pendingRequestKey = newRequestKey();

    state.submitting = true;
    renderA03();

    try {
      await Api.createOrder({
        sessionId: state.ctx.session.id,
        requestKey: state.pendingRequestKey,
        items: state.cart.map((c) => ({
          menuId: c.menuId,
          version: c.version,
          optionIds: c.optionIds,
          quantity: c.quantity,
        })),
      });

      state.cart = [];
      state.pendingRequestKey = null;
      state.submitting = false;
      showAlert('');
      state.view = 'A04';
      await refreshAll();
    } catch (err) {
      state.submitting = false;
      if (err.code === C.ERROR_CODES.PRICE_CHANGED) {
        // 최신 메뉴 가격으로 장바구니 동기화 후 재확인 요청
        const { menus } = await Api.getMenus();
        state.menus = menus;
        state.cart = state.cart.map((item) => {
          const fresh = menus.find((m) => m.id === item.menuId);
          if (!fresh) return item;
          return { ...item, unitPrice: fresh.price, version: fresh.version };
        });
        state.pendingRequestKey = newRequestKey();
      }
      showAlert(err.message);
      render();
    }
  }

  function renderA04() {
    const orders = state.ctx?.orders || [];
    const steps = ['결제 대기', '제조 대기', '만드는 중', '수령 대기', '수령 완료'];

    const ordersHtml = orders.length === 0
      ? `<div class="state-screen">
          <h2>진행 중인 주문이 없습니다</h2>
          <p>메뉴판에서 음료를 골라 첫 주문을 시작해 보세요.</p>
          <button id="btn-start-order" class="btn-primary" type="button">메뉴 보러 가기</button>
        </div>`
      : orders
          .map((ord) => {
            const disp = C.getCustomerOrderDisplay(ord);
            const stepperHtml = disp.step > 0
              ? `<div class="stepper">
                  ${steps
                    .map((label, idx) => {
                      const stepNum = idx + 1;
                      const cls = stepNum < disp.step ? 'done' : stepNum === disp.step ? 'current' : '';
                      return `<div class="step-item ${cls}">${label}</div>`;
                    })
                    .join('')}
                </div>`
              : '';

            return `
              <article class="progress-card">
                <div class="order-hero-top">
                  <div>
                    <div class="order-number-big">주문 번호 #${escapeHtml(ord.orderNumber)}</div>
                    <div class="order-item-sub">주문 시각 ${C.formatTime(ord.createdAt)} · 총 ${C.formatKRW(ord.totalAmount)}</div>
                  </div>
                  <span class="status-pill tone-${disp.tone}">${escapeHtml(disp.badge)}</span>
                </div>

                ${stepperHtml}

                <div class="status-banner-big tone-${disp.tone}">
                  <h3>${escapeHtml(disp.title)}</h3>
                  <p>${escapeHtml(disp.desc)}</p>
                </div>

                <div class="order-items-mini">
                  ${(ord.items || [])
                    .map(
                      (it) => `
                      <div>
                        <div class="order-item-line">
                          <span>${escapeHtml(it.menuName)} × ${it.quantity}</span>
                          <span>${C.formatKRW(it.subtotal)}</span>
                        </div>
                        <div class="order-item-sub">
                          ${(it.selectedOptions || []).map((o) => o.choiceName).join(', ') || '기본'}
                        </div>
                      </div>
                    `
                    )
                    .join('')}
                </div>
              </article>
            `;
          })
          .join('');

    els.main.innerHTML = `
      <section aria-label="주문 진행 현황">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:20px;">
          <h2 class="section-heading" style="margin:0;">주문 진행 현황 (총 ${orders.length}건)</h2>
          <button id="btn-extra-order" class="btn-primary" style="min-height:66px; font-size:21px;" type="button">
            + 추가 주문하기
          </button>
        </div>
        ${ordersHtml}
      </section>
    `;

    const startBtn = document.getElementById('btn-start-order');
    if (startBtn) {
      startBtn.addEventListener('click', () => {
        state.view = 'A01';
        render();
      });
    }

    const extraBtn = document.getElementById('btn-extra-order');
    if (extraBtn) {
      extraBtn.addEventListener('click', () => {
        // A05: 독립 장바구니로 추가 주문
        state.selectedCategory = 'all';
        state.view = 'A01';
        render();
      });
    }
  }

  function render() {
    updateChrome();
    if (renderUnavailableState()) return;

    if (state.view === 'A02') renderA02();
    else if (state.view === 'A03') renderA03();
    else if (state.view === 'A04') renderA04();
    else renderA01();
  }

  async function refreshAll() {
    const [ctx, menuData] = await Promise.all([Api.getCustomerContext(), Api.getMenus()]);
    state.ctx = ctx;
    state.categories = menuData.categories;
    state.menus = menuData.menus;

    // 세션 종료 시 장바구니 초기화
    if (!ctx.session && state.cart.length > 0) {
      state.cart = [];
    }

    render();
  }

  els.btnBack.addEventListener('click', () => {
    showAlert('');
    if (state.view === 'A02' && state.detail.editingCartId) {
      state.view = 'A03';
    } else {
      state.view = 'A01';
    }
    render();
  });

  els.btnOrderStatus.addEventListener('click', () => {
    showAlert('');
    state.view = 'A04';
    render();
  });

  els.btnGoConfirm.addEventListener('click', () => {
    if (state.cart.length === 0) return;
    showAlert('');
    state.view = 'A03';
    render();
  });

  // 실시간 동기화 구독
  Api.subscribe(() => {
    refreshAll();
  });
})(window);
