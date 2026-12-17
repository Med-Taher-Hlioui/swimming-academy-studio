import Link from "next/link";
import type { ReactNode } from "react";
import { formatSwimTime } from "../academy/performance/rules";

// Phase 12 demo: one fictional academy seen through the four doors. Static, fictional data only;
// nothing here reads a database or a real account.
const academy = "Académie Les Dauphins (fictive)";
const roster = [
  { name: "Yasmine B.", mark: "present" }, { name: "Omar K.", mark: "absent" }, { name: "Sami T.", mark: "present" }, { name: "Lina M.", mark: null },
] as const;
const best = [
  { event: "50 m nage libre", time: 3610, note: "−0,45 s depuis octobre" },
  { event: "50 m dos", time: 4420, note: "premier temps partagé" },
];
const markLabel = { present: "Présent", absent: "Absent" } as const;
const markClass = { present: "bg-emerald-700 text-white", absent: "bg-red-700 text-white" } as const;

function Phone({ role, title, question, children, href, cta }: { role: string; title: string; question: string; children: ReactNode; href?: string; cta?: string }) {
  return <article className="flex min-w-0 flex-col rounded-3xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby={`role-${role}`}>
    <p className="text-xs font-semibold uppercase tracking-widest text-cyan-800">{role}</p>
    <h2 id={`role-${role}`} className="mt-1 text-lg font-semibold">{title}</h2>
    <p className="mt-1 text-sm text-slate-700">{question}</p>
    <div className="mt-4 flex-1 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm">{children}</div>
    {href && cta && <Link href={href} prefetch={false} className="mt-4 inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-cyan-800 px-4 font-semibold text-cyan-900">{cta}</Link>}
  </article>;
}

export function RolesDemo() {
  return <div>
    <p className="eyebrow">DÉMONSTRATION · DONNÉES FICTIVES</p>
    <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Une académie, quatre espaces</h1>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-700">Chaque rôle voit uniquement ce dont il a besoin, en français et d’abord sur téléphone. Les noms, temps et présences ci-dessous sont inventés pour {academy}.</p>
    <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
      <Phone role="Administration" title="Vue d’ensemble" question="L’académie tourne-t-elle bien, et qui a besoin d’attention ?" href="/admin/login" cta="Connexion administrateur">
        <ul className="grid gap-2">
          <li className="rounded-xl bg-white p-3"><strong className="block text-xl">48 nageurs</strong><span className="text-slate-700">dans 5 groupes actifs</span></li>
          <li className="rounded-xl bg-white p-3"><strong className="block text-xl">82 %</strong><span className="text-slate-700">de présence ce mois-ci (présents ÷ séances renseignées)</span></li>
          <li className="rounded-xl bg-amber-50 p-3"><strong className="block">2 familles à contacter</strong><span className="text-slate-700">Omar K. : 2 absences de suite</span></li>
          <li className="rounded-xl bg-white p-3"><strong className="block">3 documents à régulariser</strong><span className="text-slate-700">dont 1 certificat qui expire bientôt</span></li>
        </ul>
      </Phone>
      <Phone role="Entraîneur" title="Appel du jour" question="Comment progresse chacun de mes nageurs ?" href="/coach/login" cta="Connexion entraîneur">
        <p className="mb-2 font-semibold">Groupe Benjamins A · 18h00</p>
        <p className="mb-2 text-slate-700">3 / 4 renseignés</p>
        <ul className="grid gap-2">{roster.map(row => <li key={row.name} className="flex items-center justify-between gap-2 rounded-xl bg-white p-2">
          <span>{row.name}</span>
          <span className={`rounded-lg px-2 py-1 text-xs font-semibold ${row.mark ? markClass[row.mark] : "border border-slate-300 text-slate-700"}`}>{row.mark ? markLabel[row.mark] : "Non renseigné"}</span>
        </li>)}</ul>
      </Phone>
      <Phone role="Parent" title="Accueil famille" question="Mon enfant vient-il, et progresse-t-il ?" href="/parent/login" cta="Connexion parent">
        <div className="grid gap-2">
          <div className="rounded-xl bg-white p-3"><strong className="block text-xl">5 présences sur 6</strong><span className="text-slate-700">ce mois-ci pour Lina</span></div>
          <div className="rounded-xl bg-white p-3"><span className="mb-1 inline-block rounded-full bg-cyan-50 px-2 text-xs font-semibold text-cyan-900">Nouveau</span><p>« Très bonne coulée après le virage, continue comme ça ! »</p><span className="text-slate-700">Coach Sami · 10 déc.</span></div>
          <div className="rounded-xl bg-emerald-50 p-3"><strong className="block">−0,45 s sur le 50 m nage libre</strong><span className="text-slate-700">depuis octobre · 3 compétences acquises</span></div>
        </div>
      </Phone>
      <Phone role="Nageur" title="Ma semaine (à venir)" question="Qu’ai-je réussi, et quelle est la suite ?">
        <div className="grid gap-2">
          <div className="rounded-xl bg-white p-3"><strong className="block">Prochaine séance</strong><span className="text-slate-700">Mardi 15 déc. · 18h00 · Coach Sami</span></div>
          <ul className="grid gap-1 rounded-xl bg-white p-3">{best.map(item => <li key={item.event} className="flex justify-between gap-2"><span>{item.event}</span><span className="text-right"><strong>{formatSwimTime(item.time).replace(".", ",")} s</strong><small className="block text-slate-700">{item.note}</small></span></li>)}</ul>
          <div className="rounded-xl bg-white p-3"><strong className="block">Prochain badge</strong><span className="text-slate-700">Respiration latérale · niveau Débutant (3 / 6)</span></div>
        </div>
        <p className="mt-3 text-xs text-slate-700">Interface nageur validée en phase 11, pas encore construite. Accès personnel à partir de 15 ans, accordé et contrôlé par un parent.</p>
      </Phone>
    </div>
  </div>;
}
