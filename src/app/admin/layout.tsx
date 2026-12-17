import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "../../features/academy/admin/admin.css";

const geist = localFont({src:"../../../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",display:"swap",variable:"--admin-geist",weight:"100 900"});

export const metadata: Metadata = { title: { default:"Shark Aquatics Admin", template:"%s | Shark Aquatics Admin" }, robots:{index:false,follow:false} };
export default function AdminLayout({children}:{children:ReactNode}) { return <div lang="fr" className={`admin-workspace ${geist.variable}`}>{children}</div>; }

