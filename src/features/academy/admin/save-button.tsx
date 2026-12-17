"use client";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
export function SaveButton({children="Save",pendingText="Saving…"}:{children?:ReactNode;pendingText?:string}) {
  const {pending}=useFormStatus();
  return <button className="button justify-self-start disabled:opacity-60" disabled={pending} aria-disabled={pending}>{pending?pendingText:children}</button>;
}
