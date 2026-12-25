// Like the example in docs/banner.md#react: the banner in the root layout, and a component that needs a yes.
import { useEffect, type DetailedHTMLProps, type HTMLAttributes } from 'react';
import { useConsent } from '../../../banner/react.js';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'kiks-banner': DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { src: string; version?: string };
    }
  }
}

const snippet = `try { if (JSON.parse(localStorage.getItem("kiks-consent")).v >= 1) document.documentElement.dataset.kiksConsent = ""; } catch {}`;

function Analytics() {
  const allowed = useConsent('analytics');
  useEffect(() => {
    if (!allowed) return;
    const script = document.createElement('script');
    script.src = '/analytics.js';
    document.head.append(script);
  }, [allowed]);
  return <output>{String(allowed)}</output>;
}

/** What goes in <body>, for an app without server rendering too. */
export function Page({ version }: { version?: string }) {
  return (
    <>
      <Analytics />
      <kiks-banner src="/cookies.json" lang="en" version={version} />
    </>
  );
}

export function Layout() {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: snippet }} />
      </head>
      <body>
        <Page />
      </body>
    </html>
  );
}
