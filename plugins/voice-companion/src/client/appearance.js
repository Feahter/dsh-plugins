// 看板娘的轻量外观设置：比例缩放与按钮样式。
// 这两项只存 localStorage 的普通 JSON，不走主题库、不调模型。

export const AVATAR_SCALE_MIN = 0.6;
export const AVATAR_SCALE_MAX = 1.6;
export const AVATAR_SCALE_STEP = 0.05;
export const AVATAR_SCALE_DEFAULT = 1;

export function clampAvatarScale(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return AVATAR_SCALE_DEFAULT;
  const stepped = Math.round(number / AVATAR_SCALE_STEP) * AVATAR_SCALE_STEP;
  return Math.round(Math.min(AVATAR_SCALE_MAX, Math.max(AVATAR_SCALE_MIN, stepped)) * 100) / 100;
}

export function parseAvatarScale(raw) {
  if (typeof raw === 'number') return clampAvatarScale(raw);
  if (typeof raw !== 'string' || raw.trim() === '') return AVATAR_SCALE_DEFAULT;
  try {
    return clampAvatarScale(JSON.parse(raw));
  } catch (error) {
    return AVATAR_SCALE_DEFAULT;
  }
}

export const BUTTON_STYLE_DEFAULT = Object.freeze({ color: '#6b85ff', radius: 50, size: 42 });
export const BUTTON_COLOR_PRESETS = Object.freeze([
  { id: 'ocean', label: '深海蓝', value: '#6b85ff' },
  { id: 'cyan', label: '极光青', value: '#39c5cf' },
  { id: 'violet', label: '星云紫', value: '#9b7bff' },
  { id: 'rose', label: '珊瑚粉', value: '#ff6b9d' },
  { id: 'amber', label: '暖阳橙', value: '#f59e42' },
  { id: 'mint', label: '薄荷绿', value: '#3ddc97' },
]);

export function normalizeHexColor(value) {
  const text = String(value == null ? '' : value).trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(text)) return text;
  if (/^#[0-9a-f]{3}$/.test(text)) return '#' + text.slice(1).split('').map((c) => c + c).join('');
  return BUTTON_STYLE_DEFAULT.color;
}

export function hexToRgb(value) {
  const hex = normalizeHexColor(value).slice(1);
  return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
}

export function sanitizeButtonStyle(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const color = normalizeHexColor(source.color);
  const rawRadius = Number(source.radius);
  const rawSize = Number(source.size);
  const radius = Number.isFinite(rawRadius) ? Math.min(50, Math.max(0, Math.round(rawRadius))) : BUTTON_STYLE_DEFAULT.radius;
  const size = Number.isFinite(rawSize) ? Math.min(56, Math.max(32, Math.round(rawSize))) : BUTTON_STYLE_DEFAULT.size;
  return { color, radius, size };
}

export function parseButtonStyle(raw) {
  if (raw && typeof raw === 'object') return sanitizeButtonStyle(raw);
  if (typeof raw === 'string' && raw.trim() !== '') {
    try { return sanitizeButtonStyle(JSON.parse(raw)); } catch (_error) { return sanitizeButtonStyle(null); }
  }
  return sanitizeButtonStyle(null);
}

export function buttonStyleVars(style) {
  const clean = sanitizeButtonStyle(style);
  const rgb = hexToRgb(clean.color);
  return {
    '--vc-ui-accent': clean.color,
    '--vc-ui-accent-rgb': rgb.join(', '),
    '--vc-ui-radius': clean.radius + '%',
    '--vc-ui-btn-size': clean.size + 'px',
  };
}

export const __appearanceTest = {
  BUTTON_STYLE_DEFAULT,
  BUTTON_COLOR_PRESETS,
};
