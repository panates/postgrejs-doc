/*
 * Replaces the Mermaid component of @docusaurus/theme-mermaid to fix a race in it.
 *
 * Mermaid is a single mutable object: each diagram calls initialize() with its colour theme and
 * then render(). The stock component starts every diagram's render at once, and starts them all
 * again when the colour mode changes. On a page opened in dark mode the colour mode changes right
 * after hydration, while the first renders are still running, and the second diagram of the page
 * was left empty. Here renders run one at a time, and a render whose settings are out of date
 * does not overwrite the result.
 */
import React, { type ReactNode, useEffect, useRef, useState } from 'react';
import ErrorBoundary from '@docusaurus/ErrorBoundary';
import { MermaidContainerClassName, useMermaidConfig } from '@docusaurus/theme-mermaid/client';
import { loadMermaid } from '@docusaurus/theme-mermaid/lib/client/loadMermaid.js';
import styles from './styles.module.css';

interface RenderResult {
  svg: string;
  bindFunctions?: (element: Element) => void;
}

let renderQueue: Promise<unknown> = Promise.resolve();

function useMermaidRenderResult(text: string): RenderResult | null {
  const config = useMermaidConfig();
  const [id] = useState(() => `mermaid-svg-${Math.round(Math.random() * 10000000)}`);
  const [result, setResult] = useState<RenderResult | null>(null);

  useEffect(() => {
    let stale = false;
    const job = renderQueue.then(async () => {
      if (stale) return;
      const mermaid = await loadMermaid();
      mermaid.initialize(config);
      try {
        const rendered = await mermaid.render(id, text);
        if (!stale) setResult(rendered);
      } catch (e) {
        document.querySelector(`#d${id}`)?.remove();
        if (!stale)
          setResult(() => {
            throw e;
          });
      }
    });
    renderQueue = job.catch(() => undefined);
    return () => {
      stale = true;
    };
  }, [id, text, config]);

  return result;
}

function MermaidRenderResult({ renderResult }: { renderResult: RenderResult }): ReactNode {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) renderResult.bindFunctions?.(ref.current);
  }, [renderResult]);
  return (
    <div
      ref={ref}
      className={`${MermaidContainerClassName} ${styles.container}`}
      dangerouslySetInnerHTML={{ __html: renderResult.svg }}
    />
  );
}

function MermaidRenderer({ value }: { value: string }): ReactNode {
  const renderResult = useMermaidRenderResult(value);
  return renderResult ? <MermaidRenderResult renderResult={renderResult} /> : null;
}

export default function Mermaid(props: { value: string }): ReactNode {
  return (
    <ErrorBoundary fallback={({ error }) => <pre>{error.message}</pre>}>
      <MermaidRenderer {...props} />
    </ErrorBoundary>
  );
}
