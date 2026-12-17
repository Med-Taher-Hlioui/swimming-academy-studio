import Link from "next/link";
import { EmptyState } from "@/components/ui";

export default function NotFound() {
  return <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-5 py-20"><h1 className="sr-only">Erreur 404 · Page introuvable</h1><EmptyState title="Page introuvable" description="Cette page n’existe pas ou vous n’y avez pas accès. Revenez au site public ou à votre espace."><div className="flex flex-wrap gap-4"><Link href="/" className="secondary-button">Site public</Link><Link href="/parent" className="secondary-button">Espace famille</Link><Link href="/coach" className="secondary-button">Espace entraîneur</Link></div></EmptyState></main>;
}
