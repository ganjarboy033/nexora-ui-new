import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  size?: number;
}

export const QrCodeBox: React.FC<QrCodeBoxProps> = ({ value, size = 188 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value.trim()) return;
    let active = true;
    QRCode.toCanvas(
      canvas,
      value,
      {
        width: size,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      },
      (err) => {
        if (!active) return;
        setError(err ? err.message : null);
      }
    );
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!value.trim()) return null;

  return (
    <div className="inline-flex flex-col items-center p-3 rounded-xl bg-white border border-[var(--nx-border)]">
      {error ? (
        <div className="text-xs text-red-600 p-4 max-w-[180px] text-center">{error}</div>
      ) : (
        <canvas ref={canvasRef} width={size} height={size} className="block rounded" />
      )}
    </div>
  );
};
