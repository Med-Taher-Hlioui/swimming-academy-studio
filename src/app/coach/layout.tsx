import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../../features/academy/coach/coach.css";
export const metadata: Metadata = { title: { default: "Espace entraîneur", template: "%s | Espace entraîneur" }, robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function Layout({ children }: { children: ReactNode }) { return <div lang="fr" className="cw-workspace">{children}</div>; }
