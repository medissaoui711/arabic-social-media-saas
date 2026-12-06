import {afterAll,describe,expect,it} from "vitest";
import {randomUUID} from "node:crypto";
import {prisma} from "./prisma";
import {withWorkspace,AccessDeniedError} from "./tenant";

const run=Boolean(process.env.DATABASE_URL);
describe.skipIf(!run)("PostgreSQL tenant isolation",()=>{
 const userId=randomUUID(),workspaceA=randomUUID(),workspaceB=randomUUID();
 const email=`tenant-test-${userId}@example.invalid`;
 afterAll(async()=>{
  await prisma.workspace.deleteMany({where:{id:{in:[workspaceA,workspaceB]}}});
  await prisma.user.deleteMany({where:{id:userId}});
 });
 it("protects audit and schedule history from parent deletion",async()=>{
  const constraints=await prisma.$queryRaw<Array<{constraint_name:string;delete_rule:string}>>`
   SELECT constraint_name,delete_rule
   FROM information_schema.referential_constraints
   WHERE constraint_name IN ('audit_events_workspace_id_fkey','schedule_event_job_fk')
   ORDER BY constraint_name
  `;
  expect(constraints).toEqual([
   {constraint_name:"audit_events_workspace_id_fkey",delete_rule:"RESTRICT"},
   {constraint_name:"schedule_event_job_fk",delete_rule:"RESTRICT"}
  ]);
 });
 it("isolates workspace rows and clears transaction-local context on pooled connections",async()=>{
  const role=await prisma.$queryRaw<Array<{rolsuper:boolean;rolbypassrls:boolean}>>`SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`;
  expect(role[0]?.rolsuper).toBe(false);
  expect(role[0]?.rolbypassrls).toBe(false);
  await prisma.user.create({data:{id:userId,email,passwordHash:"not-used-in-this-test",displayName:"Tenant test"}});
  await prisma.workspace.createMany({data:[{id:workspaceA,name:"Tenant A"},{id:workspaceB,name:"Tenant B"}]});
  await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT set_config('app.current_workspace_id',${workspaceA},true)`;
   await tx.membership.create({data:{workspaceId:workspaceA,userId,role:"OWNER"}});
  });
  await withWorkspace(userId,workspaceA,["OWNER"],async tx=>{
   await tx.contentItem.create({data:{workspaceId:workspaceA,createdById:userId,title:"Private A",body:""}});
  });
  await expect(withWorkspace(userId,workspaceB,null,async()=>true)).rejects.toBeInstanceOf(AccessDeniedError);
  const unscoped=await prisma.contentItem.findMany();
  expect(unscoped).toHaveLength(0);
  const scoped=await withWorkspace(userId,workspaceA,null,tx=>tx.contentItem.findMany({where:{workspaceId:workspaceA}}));
  expect(scoped).toHaveLength(1);
 });
});
