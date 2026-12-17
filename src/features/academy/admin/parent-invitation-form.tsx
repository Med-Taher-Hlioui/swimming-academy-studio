"use client";
import { useActionState } from "react";
import { issueParentInvitation } from "./parent-invitations";
const input="rounded-lg border border-slate-300 bg-white px-3 py-2";
export function ParentInvitationForm({swimmers}:{swimmers:{id:string;name:string}[]}) {
  const [state,action,pending]=useActionState(issueParentInvitation,{});
  return <form action={action} className="grid gap-4">
    <label className="grid gap-1 text-sm font-medium">Nageur<select name="swimmer" className={input} required><option value="">Choisir un nageur</option>{swimmers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label className="grid gap-1 text-sm font-medium">E-mail du compte vérifié<input name="email" type="email" required maxLength={254} className={input}/></label>
    <label className="grid gap-1 text-sm font-medium">Lien<select name="relationship" className={input}><option value="parent">Parent</option><option value="legal_guardian">Tuteur légal</option></select></label>
    <label className="grid gap-1 text-sm font-medium">Historique visible à partir du<input name="history" type="date" required className={input}/></label>
    <label className="flex gap-2 text-sm"><input name="verified" type="checkbox" required/>J’ai vérifié ce lien de responsable et validé la date de visibilité.</label>
    <button disabled={pending||!swimmers.length} className="button justify-self-start">{pending?"Création…":"Créer l’invitation parent"}</button>
    {state.error&&<p role="alert" className="text-sm text-red-800">{state.error}</p>}
    {state.token&&<div role="status" className="rounded-lg bg-cyan-50 p-4"><p className="mb-2 text-sm">Transmettez ce jeton à usage unique au destinataire vérifié, par un moyen sûr. Il expire dans 72 heures et ne s’affiche qu’ici.</p><code className="break-all" data-parent-token>{state.token}</code></div>}
  </form>;
}

