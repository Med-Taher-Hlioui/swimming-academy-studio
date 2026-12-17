import Link from "next/link";
import { Suspense } from "react";
import { parentSignIn } from "../../../features/academy/parent/actions";
import { ParentNotice, Section, SignInFrame } from "../../../features/academy/parent/ui";

type Props={searchParams:Promise<{notice?:string;intent?:string}>};
async function Login({searchParams}:Props) {
  const {notice,intent}=await searchParams;
  return <SignInFrame><ParentNotice code={notice}/>
    <Section title={intent==="invite"?"Connexion pour accepter une invitation":"Votre compte vérifié"}><form action={parentSignIn} className="grid gap-4">
      {intent==="invite"&&<input type="hidden" name="intent" value="invite"/>}
      <label className="grid gap-1 text-sm font-medium">Adresse e-mail<input className="rounded-lg border border-slate-300 px-3 py-2" name="email" type="email" required maxLength={254} autoComplete="username"/></label>
      <label className="grid gap-1 text-sm font-medium">Mot de passe<input className="rounded-lg border border-slate-300 px-3 py-2" name="password" type="password" required maxLength={256} autoComplete="current-password"/></label>
      <button className="button justify-self-start">Se connecter</button>
    </form></Section>
    {intent!=="invite"&&<Link href="/parent/login?intent=invite" className="mt-5 inline-block font-semibold text-cyan-800">J’ai une invitation</Link>}
    <p className="mt-5 flex flex-wrap gap-4 text-sm font-semibold"><Link className="text-cyan-800 underline" href="/coach/login">Espace entraîneur</Link><Link className="text-cyan-800 underline" href="/admin/login">Administration</Link></p>
  </SignInFrame>;
}
export default function Page(props:Props) {
  return <Suspense fallback={<p className="p-8">Chargement de la connexion…</p>}><Login {...props}/></Suspense>;
}

