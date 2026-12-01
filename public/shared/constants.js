/**
 * 우리동네 카페 (OUR TABLE) - 공통 상수 및 상태 정의
 * PRD V1.2 기준
 */
(function (global) {
  'use strict';

  const ORDER_STATUS = {
    RECEIVED: 'received',
    PREPARING: 'preparing',
    READY: 'ready',
    COLLECTED: 'collected',
    CANCELLED: 'cancelled',
  };

  const ORDER_STATUS_LABEL = {
    received: '접수됨',
    preparing: '만드는 중',
    ready: '수령 대기',
    collected: '수령 완료',
    cancelled: '취소됨',
  };

  const PAYMENT_STATUS = {
    UNPAID: 'unpaid',
    PAID: 'paid',
    REFUNDED: 'refunded',
  };

  const PAYMENT_STATUS_LABEL = {
    unpaid: '결제 대기',
    paid: '결제 완료',
    refunded: '환불 확인',
  };

  const ROLES = {
    ADMIN: 'admin',
    STAFF: 'staff',
    CUSTOMER: 'customer',
  };

  const ERROR_CODES = {
    UNAUTHENTICATED: 'UNAUTHENTICATED',
    FORBIDDEN: 'FORBIDDEN',
    INVALID_INPUT: 'INVALID_INPUT',
    PRICE_CHANGED: 'PRICE_CHANGED',
    SOLD_OUT: 'SOLD_OUT',
    SESSION_CLOSED: 'SESSION_CLOSED',
    STORE_CLOSED: 'STORE_CLOSED',
    PAYMENT_REQUIRED: 'PAYMENT_REQUIRED',
    STATE_CONFLICT: 'STATE_CONFLICT',
    RATE_LIMITED: 'RATE_LIMITED',
    NETWORK_ERROR: 'NETWORK_ERROR',
  };

  const ERROR_MESSAGES = {
    UNAUTHENTICATED: '인증이 필요합니다. 다시 로그인하거나 기기를 등록해 주세요.',
    FORBIDDEN: '이 작업을 수행할 권한이 없습니다.',
    INVALID_INPUT: '입력값이 올바르지 않습니다. 다시 확인해 주세요.',
    PRICE_CHANGED: '메뉴 가격 또는 옵션이 변경되었습니다. 금액을 다시 확인해 주세요.',
    SOLD_OUT: '품절되었거나 판매 중지된 메뉴가 포함되어 있습니다.',
    SESSION_CLOSED: '테이블 이용 세션이 종료되었습니다. 직원에게 문의해 주세요.',
    STORE_CLOSED: '현재 영업 준비 중이거나 영업이 종료되었습니다.',
    PAYMENT_REQUIRED: '카운터에서 결제 확인 후에만 제조를 시작할 수 있습니다.',
    STATE_CONFLICT: '이미 다른 직원이나 기기에서 상태가 변경되었습니다. 최신 상태로 새로고침합니다.',
    RATE_LIMITED: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
    NETWORK_ERROR: '네트워크 연결이 원활하지 않습니다. 연결을 확인한 후 다시 시도해 주세요.',
  };

  /**
   * 손님 화면(A04)에 표시할 상태별 안내 문구
   */
  function getCustomerOrderDisplay(order) {
    if (!order) return { badge: '', title: '', desc: '', step: 0, tone: 'neutral' };
    if (order.status === ORDER_STATUS.CANCELLED) {
      return {
        badge: '주문 취소',
        title: '주문이 취소되었습니다.',
        desc: order.cancelReason ? `사유: ${order.cancelReason}` : '자세한 내용은 카운터에 문의해 주세요.',
        step: -1,
        tone: 'danger',
      };
    }
    if (order.paymentStatus === PAYMENT_STATUS.UNPAID) {
      return {
        badge: '결제 대기',
        title: '카운터에서 결제해 주세요.',
        desc: '카운터에서 결제가 확인되면 바로 음료 제조를 시작합니다.',
        step: 1,
        tone: 'warning',
      };
    }
    switch (order.status) {
      case ORDER_STATUS.RECEIVED:
        return {
          badge: '제조 대기',
          title: '결제가 확인되었습니다.',
          desc: '잠시만 기다려 주시면 곧 음료를 만들기 시작합니다.',
          step: 2,
          tone: 'info',
        };
      case ORDER_STATUS.PREPARING:
        return {
          badge: '만드는 중',
          title: '음료를 정성껏 만들고 있습니다.',
          desc: '완료되면 화면과 주문 번호로 안내해 드립니다.',
          step: 3,
          tone: 'accent',
        };
      case ORDER_STATUS.READY:
        return {
          badge: '수령 대기',
          title: '카운터에서 음료를 받아 주세요!',
          desc: `주문 번호 #${order.orderNumber} 음식이 준비되었습니다.`,
          step: 4,
          tone: 'success',
        };
      case ORDER_STATUS.COLLECTED:
        return {
          badge: '수령 완료',
          title: '수령이 완료되었습니다.',
          desc: '이용해 주셔서 감사합니다. 추가 주문이 필요하시면 아래 버튼을 눌러주세요.',
          step: 5,
          tone: 'done',
        };
      default:
        return { badge: order.status, title: '상태 확인 중', desc: '', step: 1, tone: 'neutral' };
    }
  }

  function formatKRW(amount) {
    const n = Number(amount) || 0;
    return `${n.toLocaleString('ko-KR')}원`;
  }

  function formatTime(isoOrMs) {
    if (!isoOrMs) return '-';
    const d = new Date(isoOrMs);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleTimeString('ko-KR', {
      timeZone: 'Asia/Seoul',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  function formatDateTime(isoOrMs) {
    if (!isoOrMs) return '-';
    const d = new Date(isoOrMs);
    if (Number.isNaN(d.getTime())) return '-';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}`;
  }

  function getSeoulDateString(dateObj) {
    const d = dateObj ? new Date(dateObj) : new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const map = {};
    parts.forEach((p) => {
      map[p.type] = p.value;
    });
    return `${map.year}-${map.month}-${map.day}`;
  }

  global.OurTableConstants = {
    STORE_ID: 'store_local_coffee_01',
    STORE_NAME: '우리동네 카페',
    APP_NAME: 'OUR TABLE',
    SLOGAN: '사진으로 고르고, 편하게 주문하세요.',
    ORDER_STATUS,
    ORDER_STATUS_LABEL,
    PAYMENT_STATUS,
    PAYMENT_STATUS_LABEL,
    ROLES,
    ERROR_CODES,
    ERROR_MESSAGES,
    getCustomerOrderDisplay,
    formatKRW,
    formatTime,
    formatDateTime,
    getSeoulDateString,
  };
})(window);
