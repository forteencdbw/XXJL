// 状态栏时钟的显示偏好：跟设备走，不进存档（ADR-0028）。
import type { ClockStyle } from "./logic";

const STYLE_KEY = "tavern_clock_style";
const ANCIENT_ONLY_KEY = "tavern_clock_ancient_only";

export function getClockStyle(): ClockStyle {
  return localStorage.getItem(STYLE_KEY) === "digital" ? "digital" : "ancient";
}

export function setClockStyle(style: ClockStyle) {
  localStorage.setItem(STYLE_KEY, style);
}

export function getAncientOnly(): boolean {
  return localStorage.getItem(ANCIENT_ONLY_KEY) === "1";
}

export function setAncientOnly(on: boolean) {
  localStorage.setItem(ANCIENT_ONLY_KEY, on ? "1" : "0");
}
