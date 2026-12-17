"use server";
import { createLocalAdminClient } from "../../../lib/supabase/local-admin";
import { workspaceAdminConfig } from "../../../lib/supabase/local-admin-config";
import { choice, date, text, uuid } from "../backend/validation";
import { invitationToken } from "../parent/rules";
import { openAdmin } from "./access";

type State={token?:string;error?:string};
export async function issueParentInvitation(_previous:State,form:FormData):Promise<State> {
  try {
    await openAdmin();
    const config=workspaceAdminConfig();
    if(!config||form.get("verified")!=="on")return {error:"Confirmez le lien de responsable avant de créer l’invitation."};
    const email=text(form.get("email"),"email",254);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return {error:"Saisissez une adresse e-mail valide."};
    const client=await createLocalAdminClient();
    const {data,error}=await client.rpc("academy_issue_invitation",{
      p_academy:config.academy,p_email:email,p_role:"parent",p_swimmer:uuid(form.get("swimmer")),
      p_relationship:choice(form.get("relationship"),"relationship",["parent","legal_guardian"]),
      p_history_from:date(form.get("history"),"history"),p_relationship_verified:true,
    });
    const token=Array.isArray(data)?data[0]?.token:undefined;
    return !error&&invitationToken(token)?{token}:{error:"L’invitation n’a pas pu être créée. Vérifiez le nageur et réessayez."};
  } catch { return {error:"Une session administrateur active et des informations valides sont nécessaires."}; }
}

