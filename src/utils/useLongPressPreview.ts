import React, { useCallback, useEffect, useRef } from 'react';

export interface LongPressHandlers {
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
}

/**
 * Reusable long-press (~450ms) and right-click context preview hook.
 * Opens preview without mutating batch selection checkboxes, and prevents
 * the trailing click event after releasing a long-press.
 */
export function useLongPressPreview(
  onPreview: () => void,
  delayMs = 450
): {
  handlers: LongPressHandlers;
  consumeLongPress: () => boolean;
} {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);
  const lastTriggeredAtRef = useRef(0);
  const callbackRef = useRef(onPreview);
  callbackRef.current = onPreview;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const firePreview = useCallback(() => {
    clearTimer();
    triggeredRef.current = true;
    lastTriggeredAtRef.current = Date.now();
    callbackRef.current();
  }, [clearTimer]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button && e.button !== 0) return;
      // Do not hijack taps directly on interactive buttons or checkboxes inside cards
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, select, a, label')) return;

      clearTimer();
      triggeredRef.current = false;
      startPosRef.current = { x: e.clientX, y: e.clientY };
      timerRef.current = window.setTimeout(() => {
        firePreview();
      }, delayMs);
    },
    [clearTimer, delayMs, firePreview]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!startPosRef.current || timerRef.current === null) return;
      const dx = e.clientX - startPosRef.current.x;
      const dy = e.clientY - startPosRef.current.y;
      if (Math.hypot(dx, dy) > 10) {
        clearTimer();
      }
    },
    [clearTimer]
  );

  const onPointerUp = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onPointerCancel = useCallback(() => {
    clearTimer();
  }, [clearTimer]);

  const onContextMenu = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, select, a, label')) return;
      e.preventDefault();
      e.stopPropagation();
      if (Date.now() - lastTriggeredAtRef.current > 600) {
        firePreview();
      }
    },
    [firePreview]
  );

  const consumeLongPress = useCallback(() => {
    if (triggeredRef.current) {
      triggeredRef.current = false;
      return true;
    }
    return false;
  }, []);

  return {
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onContextMenu,
    },
    consumeLongPress,
  };
}
