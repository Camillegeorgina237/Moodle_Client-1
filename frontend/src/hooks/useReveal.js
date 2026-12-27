import { useEffect, useRef, useState } from "react";

// Apparition au défilement : vrai dès que l'élément entre à l'écran (une seule fois).
// Sans IntersectionObserver (vieux navigateur, tests), le contenu s'affiche tout de suite.
export default function useReveal(threshold = 0.1) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(() => typeof window === "undefined" || !("IntersectionObserver" in window));

  useEffect(() => {
    if (visible || !ref.current) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -24px 0px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [visible, threshold]);

  return [ref, visible];
}
