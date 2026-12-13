import { CityCover } from "../features/world/city-cover";

import { connection } from "next/server";
import { publicIdentityConfig } from "../features/identity/public-config";

export default async function HomePage() {
  await connection();
  return <main><CityCover project={publicIdentityConfig()}/></main>;
}
