import Link from "next/link";
import { PageHeading } from "../../../components/ui";
import { mutate } from "./actions";
import { PreviewPanel } from "./preview-panel";
import { Hidden, Panel, Save, Select } from "./ui";
import { buttons, queryId, type Query, type Repo } from "./view-helpers";

export { Attendance } from "./attendance/attendance";

const batchStates:Record<string,string>={review:"En vérification",approved:"Approuvé"};
const resolutions:Record<string,string>={open:"À traiter",excluded:"Exclue",resolved:"Résolue"};
export async function ImportReview({repo,query}:{repo:Repo;query:Query}) {
  const batches=await repo.listImportBatches({limit:50}), selected=queryId(query,"batch");
  const batch=batches.find(b=>b.id===selected), exceptions=batch?await repo.listImportExceptions(batch.id,{limit:100}):[];
  return <><PageHeading title="Suivi des imports" description="Consultez les rapports d’essai anonymisés et suivez les exceptions à vérifier. L’application du classeur n’est pas disponible."/>
    <div className="grid gap-5 xl:grid-cols-2"><Panel title="Aperçu d’un rapport anonymisé"><PreviewPanel/></Panel>
      <Panel title="Lots à vérifier">{batches.length?<ul>{batches.map((b,i)=><li key={b.id} className="border-b py-2"><Link href={"/admin/registrations?batch="+b.id} className={buttons}>{"Vérifier le lot "+(i+1)}</Link> · {b.billing_year??"Année non précisée"} · {batchStates[b.state]??b.state}</li>)}</ul>:<p>Aucun lot à vérifier pour cette académie.</p>}</Panel>
    </div>{batch&&<div className="mt-5"><Panel title="Exceptions à vérifier">
      <p className="mb-3 text-sm">État du lot : {batchStates[batch.state]??batch.state}</p>{exceptions.length?<ul className="grid gap-3">{exceptions.map(issue=><li key={issue.id} className="rounded-xl border border-slate-200 p-3"><p>{issue.reason_code.replaceAll("_"," ")} · {resolutions[issue.resolution]??issue.resolution}</p>
      {issue.resolution==="open"&&batch.state==="review"&&<form action={mutate.bind(null,"resolve")} className="mt-2 flex flex-wrap items-end gap-3"><Hidden name="id" value={issue.id}/><Hidden name="version" value={issue.row_version}/><Hidden name="batch" value={batch.id}/>
        <Select label="Décision" name="resolution" options={[["excluded","Exclure la ligne"],["resolved","Marquer comme vérifiée et résolue"]]}/><Save>Enregistrer la décision</Save></form>}</li>)}</ul>:<p>Aucune exception à vérifier.</p>}
    </Panel></div>}
  </>;
}
