export const OFFICIAL_MAIL = "boiaranyabd@gmail.com";
export async function sendOfficialMail(env, {to, replyTo, subject, text}) {
  if (!env?.MAIL_API_URL || !env?.MAIL_API_KEY || !to?.length) return false;
  try {
    const res = await fetch(env.MAIL_API_URL, {method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json","api-key":env.MAIL_API_KEY},signal:AbortSignal.timeout(8000),body:JSON.stringify({sender:{name:"Boi Aranya",email:OFFICIAL_MAIL},replyTo:{name:"Boi Aranya",email:replyTo||OFFICIAL_MAIL},to:to.map(email=>({email})),subject,textContent:text})});
    return res.ok;
  } catch { return false; }
}
