export function verificationTags(config,production=false){
 if(!production)return '';
 const tags=[];
 for(const [name,value,pattern] of [['google-site-verification',config.searchVerification?.google,/^[a-zA-Z0-9_-]{10,200}$/],['msvalidate.01',config.searchVerification?.bing,/^[a-fA-F0-9]{32}$/]]){
  if(!value)continue;if(!pattern.test(value))throw new Error('Invalid '+name+' token');tags.push(`<meta name="${name}" content="${value}">`);
 }
 return tags.join('');
}
export function trackingCsp(config,production=false){
 const script=["'self'","'wasm-unsafe-eval'"],connect=["'self'",'blob:'],img=["'self'",'data:','blob:'];
 const a=config.analytics||{};
 if(production&&a.enabled){
  if(/^G-[A-Z0-9]+$/.test(a.measurementId||'')){script.push('https://www.googletagmanager.com');connect.push('https://*.google-analytics.com','https://www.googletagmanager.com');img.push('https://*.google-analytics.com');}
  if(/^[a-z0-9]{6,20}$/.test(a.clarityId||'')){script.push('https://*.clarity.ms');connect.push('https://*.clarity.ms','https://c.bing.com');img.push('https://*.clarity.ms','https://c.bing.com');}
  if(/^[a-zA-Z0-9/+_-]{16,80}={0,2}$/.test(a.ahrefsKey||'')){script.push('https://analytics.ahrefs.com');connect.push('https://analytics.ahrefs.com');}
 }
 return `default-src 'self'; script-src ${script.join(' ')}; style-src 'self'; img-src ${img.join(' ')}; connect-src ${connect.join(' ')}; media-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`;
}
