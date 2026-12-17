import Link from "next/link";
import type { ReactNode } from "react";
import { Card, PageHeading } from "../../../components/ui";
import { parentSignOut } from "./actions";
import { parentSections, type ParentSection } from "./model";

export function ParentShell({children,academyId="",swimmer="",section="home",unread=0}:{children:ReactNode;academyId?:string;swimmer?:string;section?:ParentSection;unread?:number}) {
  const href=(next:ParentSection)=>swimmer?`/parent/children/${swimmer}?academy=${academyId}&section=${next}`:`/parent?academy=${academyId}&section=${next}`;
  return <div className="parent-shell">
    <a href="#parent-main" className="parent-skip">Aller au contenu</a>
    <aside className="parent-sidebar">
      <Link href={href("home")} className="parent-brand"><span aria-hidden="true" className="parent-brand-mark">≈</span><span>Shark Aquatics<small>Espace famille</small></span></Link>
      <p className="parent-nav-title">MON ESPACE</p>
      <nav aria-label="Navigation parent" className="parent-nav">{parentSections.map(item=><Link key={item.id} href={href(item.id)} aria-current={section===item.id?"page":undefined}><span className="parent-nav-dot" aria-hidden="true"/>{item.label}{item.id==="notifications"&&unread>0&&<span className="parent-nav-badge" aria-label={`${unread} non lue${unread>1?"s":""}`}>{unread>99?"99+":unread}</span>}</Link>)}</nav>
      <div className="parent-sidebar-footer"><Link href="/parent/invite">Accepter une invitation</Link><form action={parentSignOut}><button type="submit">Se déconnecter</button></form></div>
    </aside>
    <div className="parent-content"><header className="parent-topbar"><div><strong>Portail des familles</strong><span>Informations partagées par votre académie</span></div><span className="parent-private-label">Espace privé</span></header>
      <main id="parent-main" tabIndex={-1} className="parent-main">{children}</main>
    </div>
  </div>;
}
export function Section({title,children,className=""}:{title:string;children:ReactNode;className?:string}) {
  return <Card><section className={className}><h2 className="parent-section-title">{title}</h2>{children}</section></Card>;
}
export function Quiet({children}:{children:ReactNode}) {return <p className="parent-quiet">{children}</p>;}
export function ParentNotice({code}:{code:unknown}) {
  const messages:Record<string,string>={credentials:"La connexion a échoué. Vérifiez les informations de votre compte.",session:"Connectez-vous avec votre compte vérifié pour continuer.",role:"Ce compte n’a pas d’accès parent actif. Vous pouvez accepter une invitation de l’académie.",unavailable:"Le portail parent est momentanément indisponible.",callback:"Le lien de connexion n’a pas pu être vérifié. Veuillez vous reconnecter.",invite:"L’invitation n’a pas pu être acceptée. Vérifiez le lien et l’adresse vérifiée.",signedout:"Vous êtes déconnecté.",read:"Les notifications n’ont pas pu être marquées comme lues. Réessayez."};
  return typeof code==="string"&&Object.hasOwn(messages,code)?<p role={code==="signedout"?"status":"alert"} className="parent-notice">{messages[code]}</p>:null;
}
export function SignInFrame({children}:{children:ReactNode}) {
  return <main className="parent-auth-frame"><Link href="/parent" className="parent-auth-brand">Shark Aquatics · Espace famille</Link><PageHeading title="Connexion parent" description="Accédez aux informations que l’académie a partagées avec vous."/>{children}</main>;
}
