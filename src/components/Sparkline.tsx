import { cn } from "@/lib/utils";

type Props = {
  values: number[];
  max: number;
  label: string;
  /** fan and heat lead their chart; muted is the quieter second series. */
  tone?: "fan" | "heat" | "muted";
  /** Shades the area under the line, for a single series in a small tile. */
  area?: boolean;
  className?: string;
};

const W = 100;
const H = 30;

const STROKE = { fan: "stroke-chart-1", heat: "stroke-chart-2", muted: "stroke-chart-muted" } as const;
const FILL = { fan: "fill-chart-1/12", heat: "fill-chart-2/12", muted: "fill-chart-muted/12" } as const;

export function sparkPath(values: number[], max: number): string {
  if (values.length === 0) return "";
  const step = values.length > 1 ? W / (values.length - 1) : 0;
  return values
    .map((v, i) => {
      const y = H - (Math.min(Math.max(v, 0), max) / max) * H;
      return `${i === 0 ? "M" : "L"}${(i * step).toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

export function Sparkline({ values, max, label, tone = "fan", area, className }: Props) {
  const line = sparkPath(values, max);
  return (
    <svg
      className={className ?? "absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)]"}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {area && values.length > 1 && <path d={`${line} L${W},${H} L0,${H} Z`} className={FILL[tone]} />}
      <path
        d={line}
        vectorEffect="non-scaling-stroke"
        className={cn("fill-none [stroke-linejoin:round] [stroke-width:1.5]", STROKE[tone])}
      />
    </svg>
  );
}
