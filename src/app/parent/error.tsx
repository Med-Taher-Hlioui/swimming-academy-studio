"use client";
import { useEffect } from "react";
export default function ParentError({error,reset}:{error:Error&{digest?:string};reset:()=>void}) {
  useEffect(()=>{console.error("Parent workspace rendering error",error.digest);},[error.digest]);
  return <main className="parent-auth-frame" role="alert"><h1>Le portail est temporairement indisponible</h1><p>Les informations de votre espace n’ont pas pu être chargées. Réessayez dans un instant.</p><button className="button" onClick={()=>reset()}>Réessayer</button></main>;
}
