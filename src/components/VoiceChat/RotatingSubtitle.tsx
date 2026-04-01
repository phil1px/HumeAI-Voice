"use client";

import { useState, useEffect } from "react";

const HINTS = [
  "Ask me about my band days...",
  "Ask about my design work...",
  "Curious about my projects?",
  "Ask how I got into product design...",
  "Want to hear about touring the States?",
  "Ask about my creative process...",
];

export function RotatingSubtitle() {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setIndex((i) => (i + 1) % HINTS.length);
        setVisible(true);
      }, 500);
    }, 4000);

    return () => clearInterval(interval);
  }, []);

  return (
    <p
      className="text-sm h-5 transition-opacity duration-500"
      style={{ opacity: visible ? 1 : 0, color: "var(--subtitle-text)" }}
    >
      {HINTS[index]}
    </p>
  );
}
