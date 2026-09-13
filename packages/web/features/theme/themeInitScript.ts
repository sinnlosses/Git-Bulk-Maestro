import { THEME_STORAGE_KEY } from "./types"

/**
 * `<head>` で同期実行し、初回描画前に `html[data-theme]` を確定させるスクリプト。
 *
 * React のマウントを待つと一瞬だけ既定テーマで描画されてちらつくため、ここだけは
 * インラインスクリプトで先に当てる。保存値が無ければ OS の設定に従う。
 */
export const THEME_INIT_SCRIPT = `(function(){try{
var saved=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
var theme=saved==="light"||saved==="dark"?saved:(window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");
document.documentElement.dataset.theme=theme;
}catch(e){document.documentElement.dataset.theme="dark"}})()`
