import React, { useEffect, useRef, useState } from 'react';

/**
 * Lightweight GPU-accelerated directional scroll reveal.
 * Automatically disabled under Low-Data Mode or prefers-reduced-motion.
 */
export function Reveal({
  children,
  className = '',
  delayMs = 0,
  direction = 'up',
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  direction?: 'up' | 'left' | 'right' | 'scale';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-dir={direction}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`ks-reveal ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Smooth numeric count-up animation for hero KPI stats.
 */
export function CountUp({ target, duration = 1100 }: { target: number; duration?: number }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (!target || target <= 0) {
      setVal(0);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(target * eased));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return <>{val}</>;
}
