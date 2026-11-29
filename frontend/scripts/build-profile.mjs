export function buildProfile(config,args=[]){
 const candidate=args.includes('--candidate'),production=args.includes('--production');
 if(candidate&&production)throw new Error('Choose one build profile.');
 const name=production?'production':candidate?'candidate':'preview';
 if(production&&(config.stage!=='production'||config.contactEmailVerified!==true))throw new Error('Production is not enabled. Confirm mailbox delivery and set the reviewed site stage to production first.');
 if(candidate||production){
  const origin=new URL(config.siteOrigin);
  if(origin.protocol!=='https:'||origin.pathname!=='/'||origin.search||origin.hash)throw new Error('Public siteOrigin must be an HTTPS origin.');
  if(!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(config.contactEmail??''))throw new Error('A real contact email is required for a public build.');
 }
 return {name,directory:production?'dist-production':candidate?'dist-release':'dist',publicBuild:candidate||production,indexable:production,runtime:{...config,stage:production?'production':candidate?'release-candidate':'frontend-preview'}};
}

export const isPublicRoute=url=>!url.startsWith('/__dev/');
export const isIndexableRoute=url=>url==='/'||url==='/how-to-play/'||url==='/pricing/'||url==='/leaderboard/'||url==='/daily-challenge/';
