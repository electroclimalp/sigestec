\set ON_ERROR_STOP 0
\pset tuples_only on
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','a@x.com'),('00000000-0000-0000-0000-00000000000b','b@x.com'),('00000000-0000-0000-0000-0000000000ad','admin@x.com');
insert into auth.identities(user_id,provider) values ('00000000-0000-0000-0000-00000000000a','google'),('00000000-0000-0000-0000-00000000000a','email');
insert into auth.sessions(user_id) values ('00000000-0000-0000-0000-00000000000a');
insert into public.platform_admins(user_id,role) values ('00000000-0000-0000-0000-0000000000ad','platform_owner');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false);
insert into public.workspaces(id,name,owner_id) values ('10000000-0000-0000-0000-00000000000a','Taller A','00000000-0000-0000-0000-00000000000a');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000b',false);
insert into public.workspaces(id,name,owner_id) values ('10000000-0000-0000-0000-00000000000b','Taller B','00000000-0000-0000-0000-00000000000b');
insert into public.workspace_members(workspace_id,user_id,role) values ('10000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000a','editor') on conflict do nothing;
insert into public.sync_records(workspace_id,entity_type,entity_id,updated_by) values
 ('10000000-0000-0000-0000-00000000000b','client','c1','00000000-0000-0000-0000-00000000000a'),
 ('10000000-0000-0000-0000-00000000000b','client','c2','00000000-0000-0000-0000-00000000000b'),
 ('10000000-0000-0000-0000-00000000000a','client','a1','00000000-0000-0000-0000-00000000000a');
insert into public.sync_operation_receipts values ('10000000-0000-0000-0000-00000000000a',gen_random_uuid(),'{}');
\echo == T1 anon
set role anon; select public.delete_my_account('ELIMINAR'); reset role;
\echo == T2 sin sesion
set role authenticated; select set_config('request.jwt.claim.sub','',false); select public.delete_my_account('ELIMINAR'); reset role;
\echo == T3 confirmacion mal
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false); select public.delete_my_account('eliminar'); reset role;
\echo == T4 admin
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000ad',false); select public.delete_my_account('ELIMINAR'); reset role;
\echo == T5 A ok
set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',false); select public.delete_my_account('ELIMINAR'); reset role;
\echo == estado
select email from auth.users order by 1;
select count(*) ident_a from auth.identities where user_id='00000000-0000-0000-0000-00000000000a';
select count(*) ses_a from auth.sessions where user_id='00000000-0000-0000-0000-00000000000a';
select name from public.workspaces;
select workspace_id,user_id,role from public.workspace_members;
select workspace_id,entity_id,updated_by from public.sync_records order by 2;
select count(*) receipts from public.sync_operation_receipts;
\echo == T6 repetir A
set role authenticated; select public.delete_my_account('ELIMINAR'); reset role;
