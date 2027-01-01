export function Sparkline({ data, width = 120, height = 34, positive = true }: { data: number[]; width?: number; height?: number; positive?: boolean }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = Math.max(1, max - min);
  const pts = data.map((val, i) => {
    const x = (i / (data.length - 1)) * (width - 4) + 2;
    const y = height - 4 - ((val - min) / range) * (height - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const stroke = positive ? '#15803D' : '#B45309';
  const fillPts = `2,${height - 2} ${pts.join(' ')} ${width - 2},${height - 2}`;

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible shrink-0" aria-hidden="true">
      <polygon points={fillPts} fill={stroke} fillOpacity="0.10" />
      <polyline fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={pts.join(' ')} />
    </svg>
  );
}
