import Link from "next/link";
import type { ReactNode } from "react";
import { coachSignOut } from "./actions";
import { coachSections, type CoachSection } from "./rules";

export function CoachShell({ children, section, academy, coach }: { children: ReactNode; section?: CoachSection; academy: string; coach: string }) {
  return <div className="cw-shell">
    <a href="#cw-main" className="cw-skip">Aller au contenu</a>
    <header className="cw-header">
      <Link href="/coach" className="cw-brand"><span aria-hidden="true" className="cw-brand-mark">≈</span><span>{academy}<small>Espace entraîneur · {coach}</small></span></Link>
      <form action={coachSignOut}><button type="submit" className="cw-link-button">Se déconnecter</button></form>
    </header>
    <nav aria-label="Navigation entraîneur" className="cw-nav">
      {coachSections.map(item => <Link key={item.id} href={item.href} aria-current={section === item.id ? "page" : undefined}>{item.label}</Link>)}
    </nav>
    <main id="cw-main" tabIndex={-1} className="cw-main">{children}</main>
  </div>;
}

export function CoachTitle({ title, description, back }: { title: string; description?: string; back?: { href: string; label: string } }) {
  return <div className="cw-title">
    {back && <Link href={back.href} className="cw-back">← {back.label}</Link>}
    <h1>{title}</h1>{description && <p>{description}</p>}
  </div>;
}
export function Panel({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return <section className="cw-panel" id={id} aria-labelledby={id ? id + "-title" : undefined}><h2 id={id ? id + "-title" : undefined}>{title}</h2>{children}</section>;
}
export function Empty({ children }: { children: ReactNode }) { return <p className="cw-empty">{children}</p>; }

const notices: Record<string, [string, "status" | "alert"]> = {
  credentials: ["La connexion a échoué. Vérifiez votre e-mail et votre mot de passe.", "alert"],
  session: ["Connectez-vous avec votre compte vérifié pour continuer.", "alert"],
  role: ["Ce compte n’a pas d’accès entraîneur actif. Acceptez l’invitation envoyée par l’académie.", "alert"],
  unavailable: ["L’espace entraîneur est momentanément indisponible.", "alert"],
  invite: ["L’invitation n’a pas pu être acceptée. Vérifiez le jeton et l’adresse e-mail utilisée.", "alert"],
  signedout: ["Vous êtes déconnecté.", "status"],
  welcome: ["Invitation acceptée. Bienvenue dans l’espace entraîneur.", "status"],
  open: ["La séance n’a pas pu être ouverte. Elle n’est peut-être plus prévue aujourd’hui.", "alert"],
  close: ["La séance n’a pas pu être clôturée. Rechargez la page et réessayez.", "alert"],
  closed: ["Séance clôturée.", "status"],
  published: ["C’est fait.", "status"],
  skill: ["Compétence mise à jour.", "status"],
  failed: ["L’enregistrement a échoué. Rechargez la page et réessayez.", "alert"],
};
export function CoachNotice({ code }: { code: unknown }) {
  if (typeof code !== "string" || !Object.hasOwn(notices, code)) return null;
  const [message, role] = notices[code];
  return <p role={role} className={`cw-notice ${role === "alert" ? "is-alert" : ""}`}>{message}</p>;
}

export function AuthFrame({ title, children }: { title: string; children: ReactNode }) {
  return <main className="cw-auth"><p className="cw-auth-brand">Shark Aquatics · Espace entraîneur</p><h1>{title}</h1>{children}</main>;
}

export function NoCoachCard({ academy }: { academy: string }) {
  return <CoachShell academy={academy} coach="compte non associé">
    <CoachTitle title="Compte non associé" description="Votre compte entraîneur est actif, mais il n’est relié à aucune fiche entraîneur. Demandez à l’administration de l’académie de vous envoyer l’invitation depuis votre fiche."/>
  </CoachShell>;
}
