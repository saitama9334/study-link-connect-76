import type { ElementType, ReactNode, CSSProperties } from "react";
import { useScrollReveal } from "@/hooks/useScrollReveal";

type Direction = "up" | "left" | "right" | "scale";

interface RevealProps {
  children: ReactNode;
  as?: ElementType;
  direction?: Direction;
  delay?: number;
  className?: string;
  style?: CSSProperties;
}

export function Reveal({
  children,
  as: Tag = "div",
  direction = "up",
  delay = 0,
  className,
  style,
}: RevealProps) {
  const ref = useScrollReveal<HTMLElement>();
  const dataReveal = direction === "up" ? "" : direction;
  return (
    <Tag
      ref={ref as never}
      data-reveal={dataReveal || ""}
      className={className}
      style={{ transitionDelay: `${delay}ms`, ...style }}
    >
      {children}
    </Tag>
  );
}
