import Link from "next/link";
import type { ReactNode } from "react";
import { publicSiteConfig } from "../../../config/public-site";
import { AdminNavigation, MobileAdminNavigation } from "./navigation";
import { Card } from "../../../components/ui";
import { SaveButton } from "./save-button";
import { signOut } from "./actions";

export const links = [
  ["dashboard","Overview"],["swimmers","Swimmers"],["subscriptions","Subscriptions"],
  ["coaches","Coaches"],["groups","Groups"],["attendance","Présences"],["radar","Radar"],["documents","Documents"],["registrations","Import review"],
] as const;
export const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
export const levelOptions = [["beginner","Beginner"],["developing","Developing"],["advanced","Advanced"]] as const;
export const paymentOptions = [["paid","Paid"],["pending","Pending"],["unpaid","Unpaid"],["unknown","Unknown (dash)"],["blank","Blank (NULL)"]] as const;
export const documentOptions = [["unknown","Unknown"],["received","Received"],["missing","Missing"],["rejected","Rejected"]] as const;
const notices: Record<string,string> = {
  saved:"Modifications enregistrées.",invalid_input:"Vérifiez les informations saisies.",
  conflict:"Une règle métier ou une modification récente bloque cette opération. Vérifiez les informations et rechargez la page.",
  group_archive_blocked:"Ce groupe possède encore des affectations ou des activités futures. Terminez-les avant l’archivage.",
  level_review_required:"Choisissez un niveau vérifié avant d’enregistrer ce nageur.",
  unavailable:"Le service administrateur est momentanément indisponible.",
  session:"Connectez-vous pour accéder à l’espace administrateur.",forbidden:"Ce compte n’a pas accès à cette académie.",
  credentials:"Connexion impossible. Vérifiez vos identifiants.",guardian_phone_review:"Vérifiez le numéro de téléphone du responsable.",
};
export function Notice({code}:{code:string}) {
  const message=Object.hasOwn(notices,code) ? notices[code] : null;
  return message && <p role={code==="saved"?"status":"alert"} className="mb-5 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-950">{message}</p>;
}
export function AdminShell({section,children}:{section:string;children:ReactNode}) {
  return <div className="admin-shell"><a href="#main-content" className="skip-link">Aller au contenu</a>
    <aside className="admin-sidebar">
      <Link href="/admin/dashboard" className="admin-brand"><span className="admin-brand-mark" aria-hidden="true">≈</span><span>{publicSiteConfig.brand.name}<small>ACADEMY OS</small></span></Link>
      <p className="admin-nav-label">GESTION DE L’ACADÉMIE</p>
      <AdminNavigation section={section}/>
      <div className="admin-sidebar-footer"><span>Espace administrateur</span></div>
    </aside>
    <div className="admin-shell-body"><header className="admin-topbar">
      <MobileAdminNavigation key={section} section={section}/>
      <div className="admin-topbar-title"><span>{publicSiteConfig.brand.name}</span><small>Administration</small></div>
      <div className="admin-topbar-actions"><span className="admin-environment">Développement · données fictives</span><form action={signOut}><button className="admin-signout">Se déconnecter</button></form></div>
    </header><main id="main-content" tabIndex={-1} className="admin-main">{children}</main></div>
  </div>;
}

export function Panel({title,children}:{title:string;children:ReactNode}) {
  return <Card><h2 className="mb-4 text-lg font-semibold">{title}</h2>{children}</Card>;
}
export function Input({label,name,value,type="text",required=false,maxLength}:{label:string;name:string;value?:string|number|null;type?:string;required?:boolean;maxLength?:number}) {
  return <label className="grid gap-1 text-sm font-medium">{label}<input name={name} type={type} defaultValue={value??undefined} required={required} maxLength={maxLength} className="min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal" /></label>;
}
export function Select({label,name,options,value,required=false}:{label:string;name:string;options:readonly (readonly [string,string])[];value?:string;required?:boolean}) {
  return <label className="grid gap-1 text-sm font-medium">{label}<select name={name} defaultValue={value} required={required} className="min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal">{options.map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>;
}
export function Hidden({name,value}:{name:string;value?:string|number|null}) {
  return value===null||value===undefined ? null : <input type="hidden" name={name} value={value}/>;
}
export function Check({label,name,checked=false,value="on"}:{label:string;name:string;checked?:boolean;value?:string}) {
  return <label className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} value={value} defaultChecked={checked}/>{label}</label>;
}
export const Save = SaveButton;
export function MonthFilter({month,year=2026,swimmer}:{month:number;year?:number;swimmer?:string}) {
  return <form className="mb-5 flex flex-wrap items-end gap-3">
    <Hidden name="swimmer" value={swimmer}/><Select label="Billing period" name="month" value={String(month)} options={months.map((m,i)=>[String(i+1),m])}/><Input label="Billing year" name="year" value={year} type="number" required/><button className="secondary-button">Show period</button>
  </form>;
}

