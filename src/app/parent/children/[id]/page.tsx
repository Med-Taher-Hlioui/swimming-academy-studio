import { Suspense } from "react";
import { ParentDashboard } from "../../../../features/academy/parent/dashboard";
type Props={params:Promise<{id:string}>;searchParams:Promise<{academy?:string|string[];section?:string|string[];month?:string|string[];year?:string|string[]}>};
async function Child({params,searchParams}:Props) {
  const [{id},query]=await Promise.all([params,searchParams]);
  const academy=typeof query.academy==="string"?query.academy:"";
  const search=Object.fromEntries(Object.entries(query).map(([key,value])=>[key,Array.isArray(value)?value[0]:value]));
  return <ParentDashboard academyId={academy} swimmer={id} searchParams={search}/>;
}
export default function Page(props:Props) {
  return <Suspense fallback={<p className="p-8" role="status">Chargement du profil…</p>}><Child {...props}/></Suspense>;
}

