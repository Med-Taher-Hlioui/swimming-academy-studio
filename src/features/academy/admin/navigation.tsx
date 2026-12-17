"use client";

import Link from "next/link";
import { useRef } from "react";

export const adminNavigation = [
  ["dashboard", "Vue d’ensemble", "◫"], ["swimmers", "Nageurs", "◎"],
  ["coaches", "Entraîneurs", "◇"], ["groups", "Groupes", "▦"],
  ["subscriptions", "Abonnements", "▤"], ["attendance", "Présences", "✓"],
  ["radar", "Radar de présence", "◉"],
  ["documents", "Documents", "▧"],
  ["invitations", "Invitations parents", "↗"], ["registrations", "Suivi des imports", "↓"],
] as const;

export function AdminNavigation({ section }: { section: string }) {
  return <nav aria-label="Navigation administrateur" className="admin-nav">
    {adminNavigation.map(([path, label, icon]) => <Link key={path} href={`/admin/${path}`} prefetch={false}
      aria-current={section === path ? "page" : undefined}>
      <span aria-hidden="true" className="admin-nav-icon">{icon}</span>{label}
    </Link>)}
  </nav>;
}

export function MobileAdminNavigation({ section }: { section: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function close() { dialog.current?.close(); }
  return <div className="admin-mobile-menu">
    <button ref={trigger} type="button" className="admin-menu-button" aria-haspopup="dialog" aria-controls="admin-mobile-navigation"
      onClick={() => dialog.current?.showModal()}><span aria-hidden="true">☰</span> Menu</button>
    <dialog id="admin-mobile-navigation" ref={dialog} aria-labelledby="admin-menu-title"
      onClose={() => trigger.current?.focus()} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="admin-drawer" onClick={event => { if ((event.target as HTMLElement).closest("a")) close(); }}>
        <div className="admin-drawer-heading"><h2 id="admin-menu-title">Espace administrateur</h2><button type="button" onClick={close} aria-label="Fermer le menu">✕</button></div>
        <AdminNavigation section={section} />
      </div>
    </dialog>
  </div>;
}
