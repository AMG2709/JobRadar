// Only constrain the app to visualViewport while a software keyboard is open.
// Normal Safari toolbar changes should be handled by CSS dvh, not a cached pixel height.
export function chatKeyboardHeight(mobile:boolean, focused:boolean, layoutHeight:number, visualHeight:number, scale=1):number|null {
  if (!mobile || !focused || Math.abs(scale-1)>0.02 || !Number.isFinite(visualHeight) || visualHeight<=0 || layoutHeight-visualHeight<120) return null;
  return Math.round(visualHeight);
}
