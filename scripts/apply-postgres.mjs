// Local/offline migration executor. Production uses Prisma migrate deploy.
import pg from 'pg';import {readFileSync} from 'node:fs';
if(process.env.FRAME_LOCAL_MIGRATION!=='yes')throw Error('Local use only: set FRAME_LOCAL_MIGRATION=yes');
const url=new URL(process.env.DIRECT_URL||'');if(!['localhost','127.0.0.1'].includes(url.hostname))throw Error('Refusing non-local database');
const client=new pg.Client({connectionString:url.href});await client.connect();try{await client.query('BEGIN');await client.query(readFileSync('prisma/migrations/202611240001_initial/migration.sql','utf8'));await client.query('COMMIT');console.log('PostgreSQL migration applied locally.')}catch(e){await client.query('ROLLBACK');throw e}finally{await client.end()}
