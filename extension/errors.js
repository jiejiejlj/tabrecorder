// 将可展示的翻译键与浏览器原生异常区分开，切换语言时再翻译。
export class RecorderError extends Error {}

export function errorKey(error, fallback) {
 return error instanceof RecorderError ? error.message : fallback;
}
