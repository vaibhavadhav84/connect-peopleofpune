"use client";

import { useEffect, useRef, useState } from "react";
import type { CityProject } from "./city-login";
import { memberClient } from "./session";

export function OAuthReturn({project}:{project:CityProject}){
  const started=useRef(false);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(started.current)return;
    started.current=true;
    const code=new URLSearchParams(location.search).get("code");
    history.replaceState(null,"","/account/callback");
    if(!code || !project){setFailed(true);return;}
    memberClient(project.url,project.key).auth.exchangeCodeForSession(code).then(({error})=>{
      if(error)setFailed(true);
      else location.replace("/account");
    }).catch(()=>setFailed(true));
  },[project]);
  return <main className="account-page"><section className="panel"><h1>Member login</h1><p role="status">{failed?"Sign-in could not be completed.":"Finishing Google sign-in…"}</p>{failed && <a href="/account">Continue with email</a>}</section></main>;
}
