import Link from "next/link";
import { Suspense } from "react";
import { coachSignIn } from "../../../features/academy/coach/actions";
import { AuthFrame, CoachNotice } from "../../../features/academy/coach/ui";

type Props = { searchParams: Promise<{ notice?: string; intent?: string }> };
async function Login({ searchParams }: Props) {
  const { notice, intent } = await searchParams;
  return <AuthFrame title={intent === "invite" ? "Connexion pour accepter une invitation" : "Connexion entraîneur"}>
    <CoachNotice code={notice}/>
    <form action={coachSignIn} className="cw-auth-form">
      {intent === "invite" && <input type="hidden" name="intent" value="invite"/>}
      <label>Adresse e-mail<input name="email" type="email" required maxLength={254} autoComplete="username"/></label>
      <label>Mot de passe<input name="password" type="password" required maxLength={256} autoComplete="current-password"/></label>
      <button className="cw-button is-wide">Se connecter</button>
    </form>
    {intent !== "invite" && <Link href="/coach/login?intent=invite" className="cw-auth-link">J’ai une invitation</Link>}
    <p className="cw-auth-others"><Link href="/parent/login">Espace famille</Link> · <Link href="/admin/login">Administration</Link></p>
  </AuthFrame>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<p className="cw-loading">Chargement de la connexion…</p>}><Login {...props}/></Suspense>;
}
