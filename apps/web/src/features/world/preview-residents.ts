import type { Profile } from "@people-of-pune/contracts";

// Fictional residents make the solo walk interactive without exposing member records.
export const previewResidents = [
  { id: "preview-tara", name: "Tara Kulkarni", headline: "Product designer", interest: "Sketching the neighbourhood with other designers", avatarId: "marigold", position: [0, .85, 7.6], yaw: Math.PI },
  { id: "preview-neel", name: "Neel Patil", headline: "Software engineer", interest: "Meeting local open-source contributors", avatarId: "monsoon", position: [-2.4, .85, 3], yaw: 2.5 },
  { id: "preview-ira", name: "Ira Shah", headline: "Landscape architect", interest: "Finding walking partners in Hinjewadi", avatarId: "banyan", position: [2.1, .85, -2], yaw: -2.4 },
] satisfies { id:string; name:string; headline:string; interest:string; avatarId:Profile["avatarId"]; position:[number,number,number]; yaw:number }[];
