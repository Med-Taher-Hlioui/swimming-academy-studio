import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import "../../features/academy/parent/parent.css";
const geist=localFont({src:"../../../node_modules/next/dist/next-devtools/server/font/geist-latin.woff2",display:"swap",variable:"--parent-geist",weight:"100 900"});
export const metadata:Metadata={title:{default:"Espace famille Shark Aquatics",template:"%s | Shark Aquatics"},robots:{index:false,follow:false},referrer:"no-referrer"};
export default function Layout({children}:{children:ReactNode}) {return <div lang="fr" className={`parent-workspace ${geist.variable}`}>{children}</div>;}

