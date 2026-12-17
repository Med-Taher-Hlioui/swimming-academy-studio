"use server";
import { createLocalAdminClient } from "../../../lib/supabase/local-admin";
import { workspaceAdminConfig } from "../../../lib/supabase/local-admin-config";
import { text, uuid } from "../backend/validation";
import { invitationToken } from "../parent/rules";
import { openAdmin } from "./access";

type State = { token?: string; error?: string };
/** Issues a one-time coach token tied to one coach card; accepting it links the account to that card. */
export async function issueCoachInvitation(_previous: State, form: FormData): Promise<State> {
  try {
    await openAdmin();
    const config = workspaceAdminConfig();
    if (!config) return { error: "L’espace Admin n’est pas configuré." };
    const email = text(form.get("email"), "email", 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Saisissez une adresse e-mail valide." };
    const client = await createLocalAdminClient();
    const { data, error } = await client.rpc("academy_issue_coach_invitation", { p_academy: config.academy, p_coach: uuid(form.get("coach")), p_email: email });
    const token = Array.isArray(data) ? data[0]?.token : undefined;
    return !error && invitationToken(token) ? { token } : { error: "L’invitation n’a pas pu être créée. La fiche est peut-être déjà associée à un compte." };
  } catch { return { error: "Une session Admin active et des informations valides sont nécessaires." }; }
}
