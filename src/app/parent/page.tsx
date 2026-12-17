import { Suspense } from "react";
import { ParentDashboard } from "../../features/academy/parent/dashboard";
type Props={searchParams:Promise<{academy?:string|string[];swimmer?:string|string[];section?:string|string[];month?:string|string[];year?:string|string[]}>};
async function Workspace({searchParams}:Props) {
  const query=await searchParams;
  const academy=typeof query.academy==="string"?query.academy:"";
  const search=Object.fromEntries(Object.entries(query).map(([key,value])=>[key,Array.isArray(value)?value[0]:value]));
  return <ParentDashboard academyId={academy} swimmer={typeof query.swimmer==="string"?query.swimmer:""} searchParams={search}/>;
}
export default function Page(props:Props) {
  return <Suspense fallback={<p className="p-8" role="status">Chargement de l’espace famille…</p>}><Workspace {...props}/></Suspense>;
}

