// Development-only session state machine. A UI lock is not server token revocation.
// completeSignIn must ONLY receive true after a fresh server-verified login and AAL2 check,
// not from an existing cached session or silent token refresh. Never expose this as a public unlock API.
// Integrator must clear sensitive UI/data, stop requests, sign out/revoke as appropriate on lock,
// discard in-flight responses, detect offline/network failures and auth expiry, and check before each action.
// Server session enforcement and actual browser tests remain required.
export function createSessionGate({now=()=>Date.now(),idleMs=10*60*1000,maxMs=8*60*60*1000,onLock=()=>{}}={}){
 if(!Number.isFinite(idleMs)||idleMs<=0||!Number.isFinite(maxMs)||maxMs<idleMs)throw Error("Invalid session limits");
 let online=true,active=false,epoch=0,last=0,start=0,reason="sign-in-required",pending=false;
 function lock(why){epoch++;active=false;pending=false;last=0;start=0;reason=why;onLock(why);}
 function check(){if(active){const t=now();if(!online)lock("disconnected");else if(t<last||t<start)lock("clock-changed");else if(t-start>=maxMs)lock("session-expired");else if(t-last>=idleMs)lock("inactivity");}return active;}
 return {
  beginSignIn(){if(!online)throw Error("Reconnect before signing in.");if(check())throw Error("Already signed in.");pending=true;return ++epoch;},
  completeSignIn(attempt,verifiedFreshSession){if(!online||!pending||attempt!==epoch||verifiedFreshSession!==true)return false;pending=false;active=true;last=start=now();reason=null;return true;},
  activity(){if(!check())return false;last=now();return true;},
  check,
  disconnect(){online=false;lock("disconnected");},
  reconnect(){online=true;return {signInRequired:!check()};},
  sessionExpired(){lock("session-expired");},
  signOut(){lock("signed-out");},
  status(){check();return {locked:!active,online,reason};}
 };
}
