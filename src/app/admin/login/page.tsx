import Link from "next/link";
import { Suspense } from "react";
import { PageHeading } from "../../../components/ui";
import { signIn } from "../../../features/academy/admin/actions";
import { Input, Notice, Panel, Save } from "../../../features/academy/admin/ui";

async function Login({searchParams}:{searchParams:Promise<{notice?:string}>}) {
  const {notice}=await searchParams;
  return <main className="mx-auto max-w-xl px-4 py-12"><PageHeading title="Connexion administrateur" description="Connectez-vous avec un compte autorisé pour l’académie Shark Aquatics configurée."/>
    <Notice code={typeof notice==="string"?notice:""}/>
    <Panel title="Votre compte"><form action={signIn} className="grid gap-4">
      <Input label="Adresse e-mail" name="email" type="email" required maxLength={254}/><Input label="Mot de passe" name="password" type="password" required maxLength={256}/><Save>Se connecter</Save>
    </form></Panel>
    <p className="mt-5 flex flex-wrap gap-4 text-sm font-semibold"><Link className="text-cyan-800 underline" href="/parent/login">Espace famille</Link><Link className="text-cyan-800 underline" href="/coach/login">Espace entraîneur</Link><Link className="text-cyan-800 underline" href="/">Site public</Link></p>
  </main>;
}
export default function Page(props:Parameters<typeof Login>[0]) {
  return <Suspense fallback={<p className="p-8">Chargement de la connexion…</p>}><Login {...props}/></Suspense>;
}

