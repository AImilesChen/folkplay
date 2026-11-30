import type {Consent} from './analytics.js';

export function privacySettings(consent:Consent,configured:boolean):{title:string;body:string;actions:{label:string;action:string}[]}{
 const enabled=configured&&consent==='accepted';
 const status=!configured?'Unavailable here':consent==='unset'?'Not chosen':enabled?'On':'Off';
 const explanation=!configured?'Optional analytics is disabled in this environment.':consent==='unset'?'Optional analytics stays off until you choose to allow it.':enabled?'Your saved choice allows optional analytics. You can turn it off below.':'Your saved choice blocks optional analytics. You can turn it on below.';
 return {
  title:'Cookie & analytics settings',
  body:`<p class="cookie-intro">Your saved preference, managed in one place.</p><div class="cookie-category"><div><strong>Essential storage</strong><p>Game progress, settings and secure sign-in.</p></div><span class="cookie-state">Always on</span></div><div class="cookie-category"><div><strong>Optional analytics</strong><p>Helps us understand visits and improve gameplay.</p></div><span class="cookie-state${enabled?' is-on':''}" role="status">${status}</span></div><p class="cookie-explanation">${explanation}</p><details class="cookie-details"><summary>Tools & privacy</summary><p>Google Analytics measures visits and game events; Microsoft Clarity records masked interactions; Ahrefs measures traffic. These tools load only where allowed by your preference and our page restrictions.</p><p>Changing this preference does not affect your game, login or purchases. Turning analytics off stops tracking on this page; it does not erase data already held by providers.</p><a href="/privacy#analytics">Read the analytics notice ↗</a></details>`,
  actions:!configured?[]:consent==='unset'?[{label:'Keep analytics off',action:'consent:rejected'},{label:'Allow analytics',action:'consent:accepted'}]:[{label:enabled?'Turn analytics off':'Turn analytics on',action:enabled?'consent:rejected':'consent:accepted'}]
 };
}
