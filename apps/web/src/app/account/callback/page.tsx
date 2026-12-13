import { connection } from "next/server";
import { publicIdentityConfig } from "../../../features/identity/public-config";
import { OAuthReturn } from "../../../features/identity/oauth-return";

export default async function CallbackPage(){
  await connection();
  return <OAuthReturn project={publicIdentityConfig()}/>;
}
