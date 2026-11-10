import { GvaError } from '../renderer/ui/playback-errors.js'

const NEXT_PATH = '/dsh-pet/sing-song/next'
const ACK_PATH = '/dsh-pet/sing-song/ack'
const RELEASE_PATH = '/dsh-pet/sing-song/release'

function sendJson(res, status, value) {
  res.statusCode = status
  res.setHeader?.('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(value))
}

function statusFor(error) {
  if (error?.code === 'SESSION_REQUIRED') return 409
  if (error?.code === 'LATE_ACK' || error?.code === 'ACK_MISMATCH') return 409
  return 400
}

/**
 * Register on the existing pet plugin's guarded `route` function. The caller
 * MUST pass `guard.route` from lib/http/guard.js (or an equivalent wrapper that
 * enforces the desktop token / DSH connection policy) and the host-side
 * `resolveSession` used to bind requests to the current session.
 */
export function registerPlaybackHostRoutes({ route, json, broker, resolveSession } = {}) {
  if (typeof route !== 'function' || typeof json !== 'function' || !broker || typeof resolveSession !== 'function') {
    throw new GvaError('CONFIG', 'playing', 'route, json, broker and resolveSession are required')
  }
  route('exact','/dsh-pet/sing-song/reconcile',async(req,res)=>{
    if(req.method!=='POST'){res.statusCode=405;res.end();return;}
    const body=await json(req,res);if(!body)return;
    try{
      const result=broker.reconcileClaim({requestId:body.requestId,claimToken:body.claimToken,clientId:req.headers['x-gva-client']});
      sendJson(res,200,result);
    }catch{sendJson(res,409,{ok:false,error:'RECONCILE_REJECTED'});}
  });

  route('exact', NEXT_PATH, async (req, res) => {
    if (req.method !== 'GET') {
      res.statusCode = 405
      res.end()
      return
    }
    let sessionId
    try {
      sessionId = await resolveSession(req)
    } catch {
      sessionId = null
    }
    try{
      const stop=broker.reconcilePrimary(sessionId,req.headers['x-gva-client'],req.headers['x-gva-active-request'],req.headers['x-gva-active-token']);
      if(stop){sendJson(res,200,{ok:true,...stop});return;}
    }catch{sendJson(res,409,{ok:false,error:'ACTIVE_REQUEST_MISMATCH'});return;}
    if (!sessionId) { sendJson(res,409,{ok:false,error:'SESSION_REQUIRED'});return; }
    const request = broker.claim(sessionId,req.headers['x-gva-client'])
    if (!request) {
      if(broker.inspect().busy){sendJson(res,409,{ok:false,error:'PLAYBACK_OWNER_UNAVAILABLE'});return;}
      res.statusCode = 204
      res.end()
      return
    }
    sendJson(res, 200, { ok: true, ...request })
  })

  route('exact', ACK_PATH, async (req, res) => {
    if (req.method !== 'POST') {
      res.statusCode = 405
      res.end()
      return
    }
    let sessionId
    try {
      sessionId = await resolveSession(req)
    } catch {
      sessionId = null
    }
    if (!sessionId) {
      sendJson(res, 409, { ok: false, error: 'SESSION_REQUIRED' })
      return
    }
    const body = await json(req, res)
    if (!body) return
    try {
      const result = broker.ack({
        ownerSessionId: sessionId,
        requestId: body.requestId,
        claimToken: body.claimToken,
        ok: body.ok === true,
        phase: body.phase, controlId: body.controlId, stopped: body.stopped === true, clientId:req.headers['x-gva-client'],
        error: body.error, diagnostic: body.diagnostic,
      })
      sendJson(res, 200, result)
    } catch (error) {
      sendJson(res, statusFor(error), { ok: false, error: error.code || 'ACK_REJECTED', message: error.message })
    }
  })

  route('exact', RELEASE_PATH, async (req, res) => {
    if (req.method !== 'POST') {
      res.statusCode = 405
      res.end()
      return
    }
    let sessionId
    try {
      sessionId = await resolveSession(req)
    } catch {
      sessionId = null
    }
    // The authenticated old claimant can prove it stopped even after primary
    // changes/disappears. broker.release permits no access or ownership change.
    const body=await json(req,res);if(!body)return
    let cancelled
    try{cancelled=broker.release({ownerSessionId:sessionId,requestId:body.requestId,claimToken:body.claimToken,clientId:req.headers['x-gva-client'],stopped:body.stopped===true})}
    catch{sendJson(res,409,{ok:false,error:'RELEASE_REJECTED'});return}
    sendJson(res, 200, { ok: true, cancelled })
  })

  return { paths: { next: NEXT_PATH, ack: ACK_PATH, release: RELEASE_PATH } }
}
