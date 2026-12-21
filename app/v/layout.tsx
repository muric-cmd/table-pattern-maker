import type { Metadata } from "next";

/** FR-18 / NFR-05: no `/v/*` page is indexed, including not-found and error output. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function ViewerLayout({ children }: LayoutProps<"/v">) {
  return children;
}
