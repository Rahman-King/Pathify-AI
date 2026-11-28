import { useEffect, useState } from "react";

export type FontSize = "sm" | "md" | "lg" | "xl";

const SIZE_KEY = "pathify-fs";
const CONTRAST_KEY = "pathify-hc";

const SIZE_MAP: Record<FontSize, string> = {
  sm: "14px",
  md: "16px",
  lg: "18px",
  xl: "20px",
};

export function useA11y() {
  const [size, setSize] = useState<FontSize>("md");
  const [highContrast, setHighContrast] = useState(false);

  useEffect(() => {
    const s = (localStorage.getItem(SIZE_KEY) as FontSize) || "md";
    const hc = localStorage.getItem(CONTRAST_KEY) === "1";
    setSize(s);
    setHighContrast(hc);
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = SIZE_MAP[size];
    localStorage.setItem(SIZE_KEY, size);
  }, [size]);

  useEffect(() => {
    document.documentElement.classList.toggle("hc", highContrast);
    localStorage.setItem(CONTRAST_KEY, highContrast ? "1" : "0");
  }, [highContrast]);

  return { size, setSize, highContrast, setHighContrast };
}
