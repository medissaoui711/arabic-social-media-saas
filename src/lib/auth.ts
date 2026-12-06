import "server-only";
import {cookies} from "next/headers";
import {prisma} from "@/lib/prisma";
import {hashSessionToken,newSessionToken} from "@/lib/security";

export const SESSION_COOKIE="asms_session";
const configuredTtl=Number(process.env.SESSION_TTL_DAYS??14);
const ttlDays=Number.isFinite(configuredTtl)?Math.min(Math.max(configuredTtl,1),30):14;

export async function createSession(userId:string){
 const token=newSessionToken(),expiresAt=new Date(Date.now()+ttlDays*86400_000);
 await prisma.session.create({data:{tokenHash:hashSessionToken(token),userId,expiresAt}});
 const jar=await cookies();
 jar.set(SESSION_COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",expires:expiresAt});
}

export async function getCurrentUser(){
 const jar=await cookies(),token=jar.get(SESSION_COOKIE)?.value;
 if(!token)return null;
 const session=await prisma.session.findUnique({
  where:{tokenHash:hashSessionToken(token)},
  include:{user:{select:{id:true,email:true,displayName:true,disabledAt:true}}}
 });
 if(!session){
  jar.delete(SESSION_COOKIE);
  return null;
 }
 if(session.expiresAt<=new Date()){
  await prisma.session.deleteMany({where:{id:session.id}});
  jar.delete(SESSION_COOKIE);
  return null;
 }
 if(session.user.disabledAt){
  await prisma.session.deleteMany({where:{userId:session.userId}});
  jar.delete(SESSION_COOKIE);
  return null;
 }
 return {id:session.user.id,email:session.user.email,displayName:session.user.displayName,sessionId:session.id};
}

export async function destroyCurrentSession(){
 const jar=await cookies(),token=jar.get(SESSION_COOKIE)?.value;
 if(token)await prisma.session.deleteMany({where:{tokenHash:hashSessionToken(token)}});
 jar.delete(SESSION_COOKIE);
}

export async function destroyAllUserSessions(userId:string){
 await prisma.session.deleteMany({where:{userId}});
 const jar=await cookies();
 jar.delete(SESSION_COOKIE);
}
