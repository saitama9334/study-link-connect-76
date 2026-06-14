import { useEffect, useRef } from "react";

/**
 * Toggles `data-visible="true"` on the element when it enters the viewport.
 * Pair with `[data-reveal]` styles in src/styles.css.
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>(
  options: { threshold?: number; once?: boolean; rootMargin?: string } = {},
) {
  const { threshold = 0.15, once = true, rootMargin = "0px 0px -10% 0px" } = options;
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      el.setAttribute("data-visible", "true");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).setAttribute("data-visible", "true");
            if (once) io.unobserve(entry.target);
          } else if (!once) {
            (entry.target as HTMLElement).setAttribute("data-visible", "false");
          }
        }
      },
      { threshold, rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold, once, rootMargin]);

  return ref;
}
