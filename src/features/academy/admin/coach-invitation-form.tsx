"use client";
import { useActionState } from "react";
import { issueCoachInvitation } from "./coach-invitations";

export function CoachInvitationForm({ coach }: { coach: string }) {
  const [state, action, pending] = useActionState(issueCoachInvitation, {});
  return <form action={action} className="grid gap-3">
    <input type="hidden" name="coach" value={coach}/>
    <label className="grid gap-1 text-sm font-medium">Adresse e-mail du compte de l’entraîneur
      <input name="email" type="email" required maxLength={254} className="rounded-lg border border-slate-300 bg-white px-3 py-2" autoComplete="off"/></label>
    <button disabled={pending} className="button justify-self-start">{pending ? "Création…" : "Inviter ce coach par e-mail"}</button>
    {state.error && <p role="alert" className="text-sm text-red-800">{state.error}</p>}
    {state.token && <div role="status" className="rounded-lg bg-cyan-50 p-4">
      <p className="mb-2 text-sm">Transmettez ce jeton à usage unique à l’entraîneur, par un moyen sûr. Il expire dans 72 heures et ne s’affiche qu’ici. L’entraîneur l’utilise sur /coach/invite après s’être connecté avec cette adresse.</p>
      <code className="break-all" data-coach-token>{state.token}</code></div>}
  </form>;
}
