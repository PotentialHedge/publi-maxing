import type { ReactNode } from 'react';

export function Prose({ children }: { children: ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl space-y-4 text-[17px] leading-relaxed [&_a]:font-bold [&_a]:text-accent [&_a]:underline [&_h1]:text-4xl [&_h1]:leading-tight [&_h1]:font-bold [&_h2]:pt-4 [&_h2]:text-2xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">
      {children}
    </article>
  );
}
