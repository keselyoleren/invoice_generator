import React, { useEffect, useRef, useState } from 'react';
import { A4_HEIGHT_MM, A4_WIDTH_MM } from '../utils/pdf';

interface PreviewScalerProps {
  children: React.ReactNode;
  className?: string;
}

const MM_TO_PX = 3.7795275591;
const A4_WIDTH_PX = A4_WIDTH_MM * MM_TO_PX;
const A4_HEIGHT_PX = A4_HEIGHT_MM * MM_TO_PX;

/** Scales an A4-width document to fit its container; height follows the content (multi-page). */
const PreviewScaler: React.FC<PreviewScalerProps> = ({ children, className = '' }) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [contentHeight, setContentHeight] = useState(A4_HEIGHT_PX);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const update = () => {
      const width = outer.clientWidth;
      if (width > 0) setScale(Math.min(1, width / A4_WIDTH_PX));
      setContentHeight(inner.offsetHeight || A4_HEIGHT_PX);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(outer);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={outerRef}
      className={className}
      style={{ width: '100%', height: `${scale * contentHeight}px`, overflow: 'hidden' }}
    >
      <div
        ref={innerRef}
        style={{
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          width: `${A4_WIDTH_PX}px`,
        }}
      >
        {children}
      </div>
    </div>
  );
};

export default PreviewScaler;
