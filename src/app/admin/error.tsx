"use client";
export default function AdminError({reset}:{reset:()=>void}) {
 return <main className="mx-auto max-w-xl p-8"><h1 className="text-2xl font-semibold">Les données sont indisponibles</h1><p role="alert" className="my-4">Le chargement a échoué. Vérifiez votre connexion puis réessayez.</p><button className="overview-primary" onClick={reset}>Réessayer</button></main>;
}
