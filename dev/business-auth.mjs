// Development only. Inject an appropriately configured Supabase Auth client.
// Passkeys default off until stable relying party domain and real browser tests are approved.
export function createBusinessAuth(auth,{passkeysEnabled=false}={}){
 const read=({data,error})=>{if(error)throw Error(error.message||"Authentication failed.");return data};
 const validCode=code=>{if(typeof code!=="string"||!/^\d{6}$/.test(code.trim()))throw Error("Enter the six-digit authenticator code.");return code.trim()};
 const validEmail=email=>{if(typeof email!=="string"||!email.trim()||!email.includes("@")||email.length>254)throw Error("Enter your email address.");return email.trim()};
 async function status(){
  const result=await auth.getUser();
  if(result.error){if(result.error.name==="AuthSessionMissingError")return {stage:"signed-out"};throw Error("Unable to verify your session. Sign in again.");}
  const user=result.data?.user;
  if(!user)return {stage:"signed-out"};
  if(user.is_anonymous||!user.email_confirmed_at)return {stage:"confirmation-required"};
  const assurance=read(await auth.mfa.getAuthenticatorAssuranceLevel());
  if(assurance?.currentLevel==="aal2")return {stage:"ready",userId:user.id};
  const factors=read(await auth.mfa.listFactors());
  const totp=(factors?.totp??[]).filter(f=>f.status==="verified");
  return {stage:totp.length?"verify":"enroll",factors:totp.map(f=>({id:f.id,label:f.friendly_name||"Authenticator"}))};
 }
 async function requireReady(){const s=await status();if(s.stage!=="ready")throw Error("Complete identity verification first.");return s;}
 function checkPasskeys(method){if(!passkeysEnabled||typeof auth[method]!=="function")throw Error("Passkeys are not available here yet.");}
 return {
  status,
  requireReady,
  async requestEmailCode(email){read(await auth.signInWithOtp({email:validEmail(email),options:{shouldCreateUser:false}}));return {stage:"email-requested"};},
  async verifyEmailCode(email,token){if(typeof token!=="string"||!/^\d{6,8}$/.test(token.trim()))throw Error("Enter the code from your email.");read(await auth.verifyOtp({email:validEmail(email),token:token.trim(),type:"email"}));return status();},
  async signInWithDevice(){checkPasskeys("signInWithPasskey");read(await auth.signInWithPasskey());return status();},
  async registerDevice(){checkPasskeys("registerPasskey");await requireReady();const result=read(await auth.registerPasskey());return {id:result.id,label:result.friendly_name||"Passkey"};},
  async enrollAuthenticator(){const s=await status();if(s.stage!=="enroll")throw Error("Authenticator enrollment is not needed.");const result=read(await auth.mfa.enroll({factorType:"totp",friendlyName:"My Business"}));return {factorId:result.id,secret:result.totp.secret,uri:result.totp.uri};},
  async verifyAuthenticator(factorId,code){if(typeof factorId!=="string"||!factorId)throw Error("Choose an authenticator.");const value=validCode(code);const s=await status();if(!["verify","enroll"].includes(s.stage))throw Error("No verification is pending.");if(s.stage==="verify"&&!s.factors.some(f=>f.id===factorId))throw Error("Choose a registered authenticator.");const challenge=read(await auth.mfa.challenge({factorId}));read(await auth.mfa.verify({factorId,challengeId:challenge.id,code:value}));return requireReady();},
  async signOut(){read(await auth.signOut({scope:"local"}));return {stage:"signed-out"};}
 };
}
