import type { AnchorHTMLAttributes } from "react";

/** A link that loads the page fresh. Plan and Chat each ship their own global CSS, so client navigation would mix them. */
export function PageLink(props: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a {...props} />;
}
