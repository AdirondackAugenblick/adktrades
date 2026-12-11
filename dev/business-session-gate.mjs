// Development only. Preserve provider-managed sessions without artificial timeouts.
// Restore or refresh existing sessions silently on startup/reconnection; only prompt when no valid session remains.
// completeSignIn requires current server-verified identity and required assurance, never a cached flag.
// Pause cloud access and hide sensitive data while offline or verifying; discard stale in-flight responses.
// Manual sign-out must clear sensitive state and terminate the provider session. Browser integration pending.
export function createSessionGate({onLock=()=>{}}={}){
 let online=true,active=false,epoch=0,reason="sign-in-required",pending=false;
 function lock(why){epoch++;active=false;pending=false;reason=why;onLock(why);}
 function check(){return active&&online;}
 function begin(){if(!online)throw Error("Reconnect to verify your session.");active=false;pending=true;reason="checking-session";return ++epoch;}
 return {
  beginSignIn:begin,beginRestore:begin,
  completeSignIn(attempt,verifiedSession){if(!online||!pending||attempt!==epoch||verifiedSession!==true)return false;pending=false;active=true;reason=null;return true;},
  activity:check,check,
  disconnect(){online=false;active=false;epoch++;pending=false;reason="offline";},
  reconnect(){online=true;active=false;pending=false;epoch++;reason="checking-session";return {refreshRequired:true};},
  sessionExpired(){lock("session-expired");},
  signOut(){lock("signed-out");},
  status(){return {locked:!active,online,reason,cloudAvailable:check()};}
 };
}
