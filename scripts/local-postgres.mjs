import EmbeddedPostgres from 'embedded-postgres';
if(!process.env.FRAME_LOCAL_PG_PASSWORD)throw Error('Set FRAME_LOCAL_PG_PASSWORD for the isolated local cluster');
const pg=new EmbeddedPostgres({databaseDir:'/tmp/frame-next-postgres',user:'frame',password:process.env.FRAME_LOCAL_PG_PASSWORD,port:55432,persistent:true});
try{await pg.initialise()}catch(e){if(!String(e).includes('already exists'))throw e}
await pg.start();try{await pg.createDatabase('frame')}catch(e){if(!String(e).includes('already exists'))throw e}
console.log('Isolated PostgreSQL ready on localhost:55432; database frame.');
for(const event of ['SIGINT','SIGTERM'])process.on(event,async()=>{await pg.stop();process.exit()});await new Promise(()=>{});
