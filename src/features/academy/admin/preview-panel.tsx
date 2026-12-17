"use client";
import { useActionState } from "react";
import { reviewPreview } from "./preview-action";

export function PreviewPanel() {
  const [state,action,pending]=useActionState(reviewPreview,{});
  return <form action={action} className="grid gap-3">
    <label className="grid gap-2 text-sm font-medium">Rapport d’essai anonymisé (JSON)<textarea name="summary" required rows={6} maxLength={12000} autoComplete="off" className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"/></label>
    <p className="text-sm text-slate-600">Collez uniquement le résumé produit par l’outil d’import local. Ne collez ni lignes du classeur ni données personnelles. Cet aperçu n’est pas enregistré.</p>
    <button disabled={pending} className="button justify-self-start">{pending?"Vérification…":"Afficher l’aperçu"}</button>
    {state.error&&<p role="alert" className="text-sm text-red-800">{state.error}</p>}
    {state.preview&&<section aria-live="polite" className="rounded-lg bg-cyan-50 p-4">
      <h3 className="font-semibold">Résumé de l’essai · juin–novembre 2026</h3>
      <p className="my-2 text-sm">{state.preview.rows} lignes · {state.preview.accepted} retenues pour vérification · {state.preview.quarantined} mises de côté</p>
      <ul className="grid gap-1 text-sm">{state.preview.issues.map(i=><li key={i.category}>{i.category.replaceAll("_"," ")}: {i.count}</li>)}</ul>
      <p className="mt-2 text-sm">Aucune ligne du classeur n’a été appliquée.</p>
    </section>}
  </form>;
}

