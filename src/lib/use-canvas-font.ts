'use client';

import { useEffect, useState } from 'react';

/** The page font (next/font gives it a generated family name), once loaded, for drawing on a canvas. */
export function useCanvasFont(): string | null {
  const [family, setFamily] = useState<string | null>(null);
  useEffect(() => {
    const fam = getComputedStyle(document.body).fontFamily;
    Promise.all([document.fonts.load(`700 100px ${fam}`), document.fonts.load(`400 100px ${fam}`)])
      .catch(() => {})
      .then(() => setFamily(fam));
  }, []);
  return family;
}
