import { authenticate, createSession, closeSession, requestGuard } from '../lib/auth.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  try {
    const invalid = requestGuard(req);
    if (invalid) return res.status(invalid.status).json({error:invalid.error});
    if (req.method === 'DELETE') {
      await closeSession(req,res);
      return res.status(200).json({ok:true});
    }
    if (!['GET','POST'].includes(req.method)) return res.status(405).json({error:'Method not allowed'});
    const session = req.method === 'POST' ? await createSession(req,res) : await authenticate(req,true);
    if (!session.ok) return res.status(session.status).json({error:session.error});
    const {kind,email,name,picture,admin,feedOwner,accountId,context,expiresAt} = session;
    return res.status(200).json({kind,email,name,picture,admin,feedOwner,accountId,context,expiresAt});
  } catch { return res.status(503).json({error:'Session service unavailable.'}); }
}
