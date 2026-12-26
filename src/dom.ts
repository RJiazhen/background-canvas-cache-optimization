/**
 * DOM 辅助函数：统一处理元素查找与 2D 上下文获取的空值检查。
 */

/** 按 id 获取指定类型的 DOM 元素；元素缺失时抛出错误。 */
export function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) throw new Error("Missing element #" + id);
  return element as T;
}

/** 获取画布的 2D 上下文；画布不支持 2D 时抛出错误。 */
export function getContext2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("2D context unavailable");
  return ctx;
}
