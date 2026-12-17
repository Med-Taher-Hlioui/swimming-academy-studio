import { connection } from "next/server";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { workspaceCoachConfig } from "../../../lib/supabase/local-admin-config";
import { createLocalCoachClient } from "../../../lib/supabase/local-admin";
import { acceptCoachInvitation } from "../../../features/academy/coach/actions";
import { AuthFrame, CoachNotice } from "../../../features/academy/coach/ui";

type Props = { searchParams: Promise<{ notice?: string }> };
async function Invite({ searchParams }: Props) {
  await connection();
  if (!workspaceCoachConfig()) redirect("/coach/login?notice=unavailable");
  const client = await createLocalCoachClient();
  const { data } = await client.auth.getUser();
  if (!data.user?.email_confirmed_at || data.user.is_anonymous) redirect("/coach/login?intent=invite&notice=session");
  const { notice } = await searchParams;
  return <AuthFrame title="Accepter une invitation entraîneur">
    <p>Saisissez le jeton à usage unique remis par l’académie. Il expire après 72 heures et n’est valable qu’avec l’adresse e-mail indiquée dans l’invitation.</p>
    <CoachNotice code={notice}/>
    <form action={acceptCoachInvitation} className="cw-auth-form">
      <label>Jeton<input name="token" type="password" maxLength={43} minLength={43} required autoComplete="off"/></label>
      <button className="cw-button is-wide">Accepter l’invitation</button>
    </form>
  </AuthFrame>;
}
export default function Page(props: Props) {
  return <Suspense fallback={<p className="cw-loading">Chargement de l’invitation…</p>}><Invite {...props}/></Suspense>;
}
