import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeading } from "../../../components/ui";
import { adminPage } from "../../../features/academy/admin/access";
import { allRecords } from "../../../features/academy/admin/management-rules";
import { mutate } from "../../../features/academy/admin/actions";
import { AdminShell, Panel, Hidden, Notice, Save } from "../../../features/academy/admin/ui";
import { ParentInvitationForm } from "../../../features/academy/admin/parent-invitation-form";

const roleLabels:Record<string,string>={parent:"Parent",coach:"Entraîneur",admin:"Administrateur"};
const statusLabels:Record<string,string>={pending:"En attente",accepted:"Acceptée",revoked:"Révoquée",expired:"Expirée"};
async function Invitations({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
  await connection();
  const repo=await adminPage();
  const [records,invitations,query]=await Promise.all([allRecords(repo.listSwimmers),repo.listInvitations(),searchParams]);
  const swimmers=records.filter(s=>!s.archived_at).map(s=>({id:s.id,name:s.display_name}));
  return <AdminShell section="invitations"><Notice code={query.notice??""}/><PageHeading title="Invitations des parents" description="N’ouvrez un accès qu’après avoir vérifié le lien avec le responsable. Une fiche de contact ne donne jamais accès à l’espace famille."/>
    <Panel title="Nouvelle invitation vérifiée"><ParentInvitationForm swimmers={swimmers}/></Panel>
    <div className="mt-5"><Panel title="Historique des invitations">{invitations.length?<ul className="grid gap-4">{invitations.map(i=><li key={i.id} className="border-b pb-3"><p>{i.recipient} · {roleLabels[i.role]??i.role} · {statusLabels[i.status]??i.status}</p><p className="text-sm">Expire le {new Intl.DateTimeFormat("fr-TN",{dateStyle:"medium",timeStyle:"short",timeZone:"Africa/Tunis"}).format(new Date(i.expires_at))}</p>{i.status==="pending"&&<form action={mutate.bind(null,"revokeInvitation")}><Hidden name="id" value={i.id}/><Save>Révoquer l’invitation</Save></form>}</li>)}</ul>:<p>Aucune invitation émise.</p>}</Panel></div>
  </AdminShell>;
}
export default function Page(props:{searchParams:Promise<Record<string,string|undefined>>}) {
  return <Suspense fallback={<p className="p-8">Chargement des invitations…</p>}><Invitations {...props}/></Suspense>;
}

