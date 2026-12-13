"use client";

import { useEffect, useRef, useState } from "react";
import { EmailSignIn } from "./account";
import { memberClient } from "./session";

export type CityProject = {url:string; key:string} | null;

export function CityLogin({project,close}:{project:CityProject;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [email,setEmail]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    const panel=dialog.current;
    panel?.showModal();
    const subscription=project && memberClient(project.url,project.key).auth.onAuthStateChange((_event,session)=>{
      if(session)window.location.assign("/account");
    });
    return ()=>{subscription?.data.subscription.unsubscribe();panel?.close();};
  },[project]);
  async function google(){
    if(!project){setMessage("Google sign-in requires a connected authentication project.");return;}
    try{
      const {error}=await memberClient(project.url,project.key).auth.signInWithOAuth({
        provider:"google",options:{redirectTo:new URL("/account/callback",location.origin).href},
      });
      if(error)throw error;
    }catch{setMessage("Google sign-in could not start. Try email or return to the city.");}
  }
  function chooseEmail(){
    if(project){setEmail(true);setMessage("");}
    else setMessage("Email sign-in requires a connected authentication project.");
  }
  return <dialog ref={dialog} className="city-login" aria-label="Member login" onCancel={event=>{event.preventDefault();close();}}>
    <header><span>Member login</span><button type="button" aria-label="Close login" onClick={close}>Esc</button></header>
    {email && project ? <EmailSignIn client={memberClient(project.url,project.key)}/> : <>
      <h2>Welcome back</h2>
      <button type="button" className="login-choice" onClick={google}><b aria-hidden="true">G</b> Continue with Google</button>
      <div className="login-or">or</div>
      <button type="button" className="login-choice" onClick={chooseEmail}><span aria-hidden="true">✉</span> Continue with email</button>
      <p className="login-register">New here? <button type="button" onClick={chooseEmail}>Create a profile</button></p>
    </>}
    {message && <p role="status">{message}</p>}
  </dialog>;
}
