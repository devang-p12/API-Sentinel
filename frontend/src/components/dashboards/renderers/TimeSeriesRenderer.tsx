import { useState, useMemo } from 'react';
import type { MetricQueryResult } from '@/lib/api';

interface TimeSeriesRendererProps {
  data: MetricQueryResult;
  metric: string;
}

const SERIES_COLORS = [
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#8b5cf6', // Violet
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#ef4444', // Red
  '#14b8a6', // Teal
  '#a855f7', // Purple
];

export function TimeSeriesRenderer({ data }: TimeSeriesRendererProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredSeriesId, setHoveredSeriesId] = useState<string | null>(null);
  const [isolatedSeriesId, setIsolatedSeriesId] = useState<string | null>(null);
  const [hoveredTimestamp, setHoveredTimestamp] = useState<string | null>(null);

  const multiSeries = useMemo(() => {
    const raw = data.monitorSeries || [];
    return raw
      .map((s, idx) => ({
        ...s,
        indexNumber: idx + 1,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        validPoints: (s.points || []).filter(
          (p): p is { timestamp: string; value: number } =>
            p.value !== null && p.value !== undefined && !isNaN(p.value),
        ),
      }))
      .filter((s) => s.validPoints.length > 0);
  }, [data.monitorSeries]);

  const isMultiMonitor = multiSeries.length > 1;

  // Multi-Monitor Comparison View (All APIs / All Monitors)
  if (isMultiMonitor) {
    const visibleSeries = isolatedSeriesId
      ? multiSeries.filter((s) => s.monitorId === isolatedSeriesId)
      : multiSeries;

    const allValues = visibleSeries.flatMap((s) => s.validPoints.map((p) => p.value));
    const minVal = allValues.length > 0 ? Math.min(...allValues) : 0;
    const maxVal = allValues.length > 0 ? Math.max(...allValues) : 1;
    const valRange =
      maxVal - minVal === 0 ? Math.max(1, maxVal * 0.1 || 1) : maxVal - minVal;

    const width = 600;
    const height = 180;
    const padX = 40;
    const padY = 20;
    const chartW = width - padX * 2;
    const chartH = height - padY * 2;

    const allTimestamps = visibleSeries
      .flatMap((s) => s.validPoints.map((p) => new Date(p.timestamp).getTime()))
      .sort((a, b) => a - b);

    const fromMs = data.timeRange?.from
      ? new Date(data.timeRange.from).getTime()
      : allTimestamps[0] ?? Date.now();
    const toMs = data.timeRange?.to
      ? new Date(data.timeRange.to).getTime()
      : allTimestamps[allTimestamps.length - 1] ?? Date.now();
    const timeSpan = Math.max(1, toMs - fromMs);

    const uniqueTimestamps = Array.from(
      new Set(visibleSeries.flatMap((s) => s.validPoints.map((p) => p.timestamp))),
    ).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    const formatAxisDate = (isoStr: string) => {
      const d = new Date(isoStr);
      const isMultiDay = timeSpan > 24 * 60 * 60 * 1000;
      if (isMultiDay) {
        return d.toLocaleDateString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const startLabel = formatAxisDate(new Date(fromMs).toISOString());
    const endLabel = formatAxisDate(new Date(toMs).toISOString());

    const hoveredX = hoveredTimestamp
      ? padX +
        Math.max(0, Math.min(1, (new Date(hoveredTimestamp).getTime() - fromMs) / timeSpan)) *
          chartW
      : null;

    return (
      <div className="flex flex-col h-full justify-between p-3 select-none gap-1.5">
        {/* Header telemetry info */}
        <div className="flex items-center justify-between text-xs px-1 gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="font-mono font-semibold text-foreground text-xs">
              {multiSeries.length} Monitors Compared
            </span>
            {hoveredTimestamp && (
              <span className="text-[10px] font-mono text-muted-foreground">
                @ {new Date(hoveredTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            {isolatedSeriesId && (
              <button
                type="button"
                onClick={() => setIsolatedSeriesId(null)}
                className="text-[10px] font-mono text-primary underline"
              >
                Show all
              </button>
            )}
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span>Min: {minVal}{data.unit}</span>
            <span>Max: {maxVal}{data.unit}</span>
          </div>
        </div>

        {/* Multi-Series SVG Canvas */}
        <div className="relative w-full flex-1 min-h-[125px]">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-full overflow-visible"
            preserveAspectRatio="none"
            onMouseLeave={() => {
              setHoveredTimestamp(null);
              setHoveredSeriesId(null);
            }}
          >
            {/* Grid lines */}
            <line
              x1={padX}
              y1={padY}
              x2={width - padX}
              y2={padY}
              stroke="currentColor"
              strokeDasharray="3 3"
              className="text-border/40"
            />
            <line
              x1={padX}
              y1={padY + chartH / 2}
              x2={width - padX}
              y2={padY + chartH / 2}
              stroke="currentColor"
              strokeDasharray="3 3"
              className="text-border/40"
            />
            <line
              x1={padX}
              y1={height - padY}
              x2={width - padX}
              y2={height - padY}
              stroke="currentColor"
              className="text-border"
            />

            {/* Individual Colored Monitor Lines */}
            {visibleSeries.map((series) => {
              const coords = series.validPoints.map((p) => {
                const t = new Date(p.timestamp).getTime();
                const progress = Math.max(0, Math.min(1, (t - fromMs) / timeSpan));
                const x = padX + progress * chartW;
                const y = padY + chartH - ((p.value - minVal) / valRange) * chartH;
                return { x, y, point: p };
              });

              const linePath = coords.reduce(
                (acc, curr, idx) => (idx === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`),
                '',
              );

              const isDimmed =
                hoveredSeriesId !== null && hoveredSeriesId !== series.monitorId;
              const isFocused = hoveredSeriesId === series.monitorId;

              return (
                <g
                  key={series.monitorId}
                  style={{ opacity: isDimmed ? 0.18 : 1, transition: 'opacity 120ms ease' }}
                >
                  {coords.length > 1 && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke={series.color}
                      strokeWidth={isFocused ? 2.75 : 1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  {coords.map((c, idx) => (
                    <circle
                      key={idx}
                      cx={c.x}
                      cy={c.y}
                      r={
                        coords.length === 1 || hoveredTimestamp === c.point.timestamp || isFocused
                          ? 3.5
                          : 1.75
                      }
                      fill={series.color}
                    />
                  ))}
                </g>
              );
            })}

            {/* Hover crosshair & column targets */}
            {hoveredX !== null && (
              <line
                x1={hoveredX}
                y1={padY}
                x2={hoveredX}
                y2={height - padY}
                stroke="currentColor"
                strokeDasharray="2 2"
                className="text-foreground/50 pointer-events-none"
              />
            )}

            {uniqueTimestamps.map((ts) => {
              const progress = Math.max(
                0,
                Math.min(1, (new Date(ts).getTime() - fromMs) / timeSpan),
              );
              const x = padX + progress * chartW;
              const colW = Math.max(14, chartW / Math.max(1, uniqueTimestamps.length));
              return (
                <rect
                  key={ts}
                  x={x - colW / 2}
                  y={0}
                  width={colW}
                  height={height}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoveredTimestamp(ts)}
                />
              );
            })}
          </svg>

          {/* Y-axis min/max labels */}
          <span className="absolute left-0 top-3 text-[9px] font-mono text-muted-foreground pointer-events-none">
            {maxVal}{data.unit}
          </span>
          <span className="absolute left-0 bottom-4 text-[9px] font-mono text-muted-foreground pointer-events-none">
            {minVal}{data.unit}
          </span>
        </div>

        {/* Time axis range */}
        <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground px-1 border-t border-border/40 pt-1">
          <span>{startLabel}</span>
          <span>{endLabel}</span>
        </div>

        {/* Numbered Monitor Index & Color Legend */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/40 max-h-[68px] overflow-y-auto">
          {multiSeries.map((series) => {
            const hoveredPoint = hoveredTimestamp
              ? series.validPoints.find((p) => p.timestamp === hoveredTimestamp)
              : null;
            const displayVal = hoveredPoint ? hoveredPoint.value : series.latestValue;
            const isIsolated = isolatedSeriesId === series.monitorId;

            return (
              <button
                key={series.monitorId}
                type="button"
                onMouseEnter={() => setHoveredSeriesId(series.monitorId)}
                onMouseLeave={() => setHoveredSeriesId(null)}
                onClick={() =>
                  setIsolatedSeriesId((prev) =>
                    prev === series.monitorId ? null : series.monitorId,
                  )
                }
                title={`${series.monitorName}${series.url ? ` (${series.method || ''} ${series.url})` : ''} — Click to isolate`}
                className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 text-[10px] font-mono border transition-colors ${
                  isIsolated
                    ? 'border-foreground bg-muted font-semibold'
                    : 'border-border/70 bg-background/60 hover:border-foreground/50'
                }`}
              >
                <span className="text-muted-foreground">#{series.indexNumber}</span>
                <span
                  className="size-2 rounded-full shrink-0"
                  style={{ backgroundColor: series.color }}
                />
                <span className="text-foreground truncate max-w-[120px]">
                  {series.monitorName}
                </span>
                <span className="text-muted-foreground">
                  {displayVal !== null && displayVal !== undefined
                    ? `${displayVal}${data.unit}`
                    : '—'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Single-Series Fallback View
  const points = data.timeSeries || [];
  const validPoints = points.filter(
    (p): p is { timestamp: string; value: number; label?: string } =>
      p.value !== null && p.value !== undefined && !isNaN(p.value),
  );

  if (validPoints.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[160px] text-muted-foreground text-xs p-4 text-center">
        <span>No telemetry recordings in selected time window</span>
      </div>
    );
  }

  const numericValues = validPoints.map((p) => p.value);
  const minVal = Math.min(...numericValues);
  const maxVal = Math.max(...numericValues);
  const valRange = maxVal - minVal === 0 ? Math.max(1, maxVal * 0.1 || 1) : maxVal - minVal;

  const width = 600;
  const height = 180;
  const padX = 40;
  const padY = 24;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const fromMs = data.timeRange?.from
    ? new Date(data.timeRange.from).getTime()
    : new Date(validPoints[0].timestamp).getTime();
  const toMs = data.timeRange?.to
    ? new Date(data.timeRange.to).getTime()
    : new Date(validPoints[validPoints.length - 1].timestamp).getTime();
  const timeSpan = Math.max(1, toMs - fromMs);

  const coords = validPoints.map((p) => {
    const t = new Date(p.timestamp).getTime();
    const progress = Math.max(0, Math.min(1, (t - fromMs) / timeSpan));
    const x =
      validPoints.length === 1 && !data.timeRange?.from
        ? padX + chartW / 2
        : padX + progress * chartW;
    const y = padY + chartH - ((p.value - minVal) / valRange) * chartH;
    return { x, y, point: p };
  });

  const isSinglePoint = coords.length === 1;

  const linePath = coords.reduce((acc, curr, idx) => {
    return idx === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`;
  }, '');

  const areaPath = !isSinglePoint
    ? `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`
    : '';

  const hovered = hoveredIndex !== null ? coords[hoveredIndex] : null;

  const formatAxisDate = (isoStr: string) => {
    const d = new Date(isoStr);
    const isMultiDay = timeSpan > 24 * 60 * 60 * 1000;
    if (isMultiDay) {
      return d.toLocaleDateString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const startLabel = data.timeRange?.from
    ? formatAxisDate(data.timeRange.from)
    : formatAxisDate(validPoints[0].timestamp);
  const endLabel = data.timeRange?.to
    ? formatAxisDate(data.timeRange.to)
    : formatAxisDate(validPoints[validPoints.length - 1].timestamp);

  return (
    <div className="flex flex-col h-full justify-between p-3 select-none">
      {/* Header telemetry info */}
      <div className="flex items-center justify-between text-xs px-1">
        <div className="flex items-center gap-2">
          <span className="font-mono font-semibold text-foreground text-sm">
            {hovered
              ? `${hovered.point.value} ${data.unit}`
              : `${data.summary.current ?? '—'} ${data.unit}`}
          </span>
          {hovered ? (
            <span className="text-[11px] font-mono text-muted-foreground">
              @{' '}
              {new Date(hovered.point.timestamp).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          ) : isSinglePoint ? (
            <span className="text-[10px] font-mono text-amber-500 bg-amber-500/10 px-1.5 py-0.5 border border-amber-500/20">
              1 recorded point
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
          <span>Min: {minVal}{data.unit}</span>
          <span>Max: {maxVal}{data.unit}</span>
          <span>Avg: {data.summary.avg ?? '—'}{data.unit}</span>
        </div>
      </div>

      {/* SVG Canvas */}
      <div className="relative w-full h-full min-h-[140px] mt-1">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-full overflow-visible"
          preserveAspectRatio="none"
          onMouseLeave={() => setHoveredIndex(null)}
        >
          <defs>
            <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.25" className="text-primary" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0.0" className="text-primary" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line
            x1={padX}
            y1={padY}
            x2={width - padX}
            y2={padY}
            stroke="currentColor"
            strokeDasharray="3 3"
            className="text-border/40"
          />
          <line
            x1={padX}
            y1={padY + chartH / 2}
            x2={width - padX}
            y2={padY + chartH / 2}
            stroke="currentColor"
            strokeDasharray="3 3"
            className="text-border/40"
          />
          <line
            x1={padX}
            y1={height - padY}
            x2={width - padX}
            y2={height - padY}
            stroke="currentColor"
            className="text-border"
          />

          {/* Single point guideline if only 1 point is recorded in the entire window */}
          {isSinglePoint && (
            <line
              x1={padX}
              y1={coords[0].y}
              x2={width - padX}
              y2={coords[0].y}
              stroke="currentColor"
              strokeDasharray="4 4"
              className="text-primary/40"
            />
          )}

          {/* Area Fill */}
          {!isSinglePoint && <path d={areaPath} fill="url(#chartGradient)" />}

          {/* Main Trend Line */}
          {!isSinglePoint && (
            <path
              d={linePath}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-primary"
            />
          )}

          {/* Interactive Data Points and Crosshair */}
          {coords.map((c, i) => (
            <g key={i}>
              {isSinglePoint && (
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={8}
                  className="fill-primary/20 animate-ping pointer-events-none"
                />
              )}
              <circle
                cx={c.x}
                cy={c.y}
                r={isSinglePoint ? 4.5 : hoveredIndex === i ? 4 : 2}
                className={
                  isSinglePoint || hoveredIndex === i
                    ? 'fill-primary stroke-background stroke-2'
                    : 'fill-primary/70'
                }
              />
              <rect
                x={c.x - Math.max(12, chartW / coords.length / 2)}
                y={0}
                width={Math.max(24, chartW / coords.length)}
                height={height}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoveredIndex(i)}
              />
            </g>
          ))}

          {/* Active Hover Crosshair Line */}
          {hovered && (
            <line
              x1={hovered.x}
              y1={padY}
              x2={hovered.x}
              y2={height - padY}
              stroke="currentColor"
              strokeDasharray="2 2"
              className="text-primary/70 pointer-events-none"
            />
          )}
        </svg>
      </div>

      {/* Time axis range */}
      <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground px-1 mt-1 border-t border-border/40 pt-1">
        <span>{startLabel}</span>
        {isSinglePoint && (
          <span className="text-[9px] text-muted-foreground/70">
            Recorded at{' '}
            {new Date(coords[0].point.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        )}
        <span>{endLabel}</span>
      </div>
    </div>
  );
}
