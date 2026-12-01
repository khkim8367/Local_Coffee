/**
 * 우리동네 카페 (OUR TABLE) - Firebase 설정 및 실행 모드 관리
 *
 * - 실제 Firebase 프로젝트 연결 시 FIREBASE_CONFIG 값을 입력하고
 *   USE_PREVIEW_MODE 를 false 로 전환하세요.
 * - 실습/미리보기 환경에서는 비밀키 없이도 동작하도록 로컬 저장소 + BroadcastChannel
 *   기반의 실시간 동기화 미리보기 모드를 기본 제공합니다.
 */
(function (global) {
  'use strict';

  const FIREBASE_CONFIG = {
    apiKey: 'YOUR_FIREBASE_API_KEY',
    authDomain: 'your-project-id.firebaseapp.com',
    projectId: 'your-project-id',
    storageBucket: 'your-project-id.appspot.com',
    messagingSenderId: '000000000000',
    appId: '1:000000000000:web:0000000000000000',
  };

  function isConfigured() {
    return (
      FIREBASE_CONFIG.apiKey &&
      !FIREBASE_CONFIG.apiKey.startsWith('YOUR_') &&
      FIREBASE_CONFIG.projectId !== 'your-project-id'
    );
  }

  global.OurTableConfig = {
    FIREBASE_CONFIG,
    USE_PREVIEW_MODE: !isConfigured(),
    API_BASE_URL: '/api',
    CHANNEL_NAME: 'our_table_realtime_sync_v1',
    STORAGE_KEY: 'our_table_db_v1',
    DEVICE_STORAGE_KEY: 'our_table_device_cred_v1',
    OWNER_SESSION_KEY: 'our_table_owner_auth_v1',
  };
})(window);
