"use server";
import { openAdmin } from "./access";
import { readDryRun, type DryRun } from "./preview";
import { AcademyError } from "../backend/validation";

type State = { preview?:DryRun; error?:string };
export async function reviewPreview(_previous:State, form:FormData):Promise<State> {
  try {
    await openAdmin();
    return {preview:readDryRun(form.get("summary"))};
  } catch(error) {
    if(error instanceof AcademyError && error.code==="invalid_input") return {error:"Utilisez le résumé JSON anonymisé de l’essai d’import (phase 2)."};
    return {error:"Une session administrateur active est nécessaire pour consulter ce rapport."};
  }
}

