/**
 * 交互控件：滚动速度、缩放、整行条带开关、清空缓存、暂停，
 * 以及三块海报墙画布共享的拖拽平移和滚轮缩放。
 */
import { CONFIG } from "./config";
import type { State } from "./types";

export interface ControlsDom {
  speedInput: HTMLInputElement;
  speedOut: HTMLOutputElement;
  zoomInput: HTMLInputElement;
  zoomOut: HTMLOutputElement;
  stripsInput: HTMLInputElement;
  resetButton: HTMLButtonElement;
  toggleButton: HTMLButtonElement;
  canvases: HTMLCanvasElement[];
}

export interface ControlsHooks {
  onReset(): void;
  onZoom(): void;
  onToggle(): void;
}

/**
 * 绑定控件事件。hooks 提供 onReset / onZoom / onToggle，
 * 由 main.ts 注入，避免控件模块直接依赖绘制模块的内部状态。
 */
export function bindControls(
  state: State,
  dom: ControlsDom,
  hooks: ControlsHooks,
): { applyZoom(): void } {
  const {
    speedInput,
    speedOut,
    zoomInput,
    zoomOut,
    stripsInput,
    resetButton,
    toggleButton,
    canvases,
  } = dom;

  /** 把缩放滑块的值应用到画布缩放比例并刷新读数。 */
  function applyZoom(): void {
    state.zoom = Number(zoomInput.value) / 100;
    zoomOut.textContent = state.zoom.toFixed(2) + "×";
  }

  speedInput.addEventListener("input", () => {
    state.speed = Number(speedInput.value);
    speedOut.textContent = state.speed + " px/s";
  });
  zoomInput.addEventListener("input", applyZoom);
  stripsInput.addEventListener("change", () => {
    state.stripsEnabled = stripsInput.checked;
  });
  resetButton.addEventListener("click", () => hooks.onReset());
  toggleButton.addEventListener("click", () => {
    state.paused = !state.paused;
    toggleButton.textContent = state.paused ? "继续" : "暂停";
    hooks.onToggle();
  });

  // 三块画布共享同一套拖拽平移与滚轮缩放。
  let drag: { pointerId: number; startX: number; startPan: number } | null = null;
  for (const canvas of canvases) {
    canvas.addEventListener("pointerdown", (event) => {
      drag = { pointerId: event.pointerId, startX: event.clientX, startPan: state.manualPan };
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", (event) => {
      if (drag === null || drag.pointerId !== event.pointerId) return;
      const rect = canvas.getBoundingClientRect();
      const canvasScale = CONFIG.W / rect.width;
      state.manualPan = drag.startPan + ((event.clientX - drag.startX) * canvasScale) / state.zoom;
    });
    const endDrag = (event: PointerEvent): void => {
      if (drag === null || drag.pointerId !== event.pointerId) return;
      drag = null;
      canvas.classList.remove("dragging");
    };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        const current = Number(zoomInput.value);
        const next = Math.min(400, Math.max(50, current - event.deltaY * 0.05));
        zoomInput.value = String(Math.round(next));
        applyZoom();
      },
      { passive: false },
    );
  }

  speedOut.textContent = state.speed + " px/s";
  applyZoom();
  return { applyZoom };
}
