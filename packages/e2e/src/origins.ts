// 静的配信のプロセスも読み込むため、import を持たない定数だけにする。
// ホスト名は 127.0.0.1 に固定する(偽プラットフォームは 127.0.0.1 でだけ待機する)。
export const WEB_PORT = 4020
export const FAKE_PLATFORM_PORT = 4021
export const WEB_ORIGIN = `http://127.0.0.1:${WEB_PORT}`
export const FAKE_PLATFORM_ORIGIN = `http://127.0.0.1:${FAKE_PLATFORM_PORT}`
