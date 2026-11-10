export const OWNERSHIP_STATES = Object.freeze({ UNKNOWN: 'UNKNOWN', OBSERVED_EXTERNAL: 'OBSERVED_EXTERNAL',
  CREATION_PENDING: 'CREATION_PENDING', OWNED: 'OWNED' })
const fields = ['state', 'instanceId', 'service', 'mode', 'generation', 'createdAt', 'pid', 'port', 'owner']
const issued = new WeakMap()
export const ownershipError = reason => Object.assign(new Error(reason), { reason })
const fail = reason => { throw ownershipError(reason) }
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(value)
const validPid = value => Number.isInteger(value) && value > 0 && value <= 0xffffffff

// Structural validation is deliberately not an ownership/control proof.
export function validateOwnershipRecord(record, { instanceId, generation } = {}) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
    Object.keys(record).sort().join() !== [...fields, ...(Object.hasOwn(record, 'runtimeControlProof') ? ['runtimeControlProof'] : [])].sort().join() ||
    !identifier(record.instanceId) || !identifier(record.generation) || record.service !== 'ollama' || record.port !== 11434 ||
    !Object.values(OWNERSHIP_STATES).includes(record.state)) fail('ownership_record_invalid')
  if (generation !== undefined && record.generation !== generation) fail('ownership_generation_mismatch')
  if (instanceId !== undefined && record.instanceId !== instanceId) fail('ownership_instance_mismatch')
  const empty = record.pid === null && record.owner === null && record.createdAt === null
  if (record.state === 'UNKNOWN' && (record.mode !== 'unknown' || !empty) ||
    record.state === 'OBSERVED_EXTERNAL' && (record.mode !== 'external' || record.owner !== null || record.createdAt !== null || !validPid(record.pid)) ||
    ['CREATION_PENDING', 'OWNED'].includes(record.state) && (record.mode !== 'owned' || !identifier(record.owner) ||
      !Number.isSafeInteger(record.createdAt) || record.createdAt < 0 ||
      !(record.state === 'CREATION_PENDING' && record.pid === null || validPid(record.pid)))) fail('ownership_record_invalid')
  let runtimeControlProof
  if (Object.hasOwn(record, 'runtimeControlProof')) {
    const proof = record.runtimeControlProof
    if (record.state !== 'OWNED' || !proof || Object.keys(proof).sort().join() !==
      ['type','jobName','instanceId','generation','pid','processCreatedAtFileTime','killOnClose'].sort().join() ||
      proof.type !== 'windows-job' || proof.instanceId !== record.instanceId || proof.generation !== record.generation || proof.pid !== record.pid ||
      proof.jobName !== `Local\\lumen.Ollama.${record.instanceId}.${record.generation}` || proof.killOnClose !== true ||
      typeof proof.processCreatedAtFileTime !== 'string' || !/^\d{1,20}$/.test(proof.processCreatedAtFileTime)) fail('ownership_control_proof_invalid')
    runtimeControlProof = Object.freeze({ ...proof })
  }
  return Object.freeze({ ...record, ...(runtimeControlProof ? { runtimeControlProof } : {}) })
}

export function createOwnershipState({ instanceId, generation }) {
  return validateOwnershipRecord({ state: 'UNKNOWN', instanceId, service: 'ollama', mode: 'unknown', generation,
    createdAt: null, pid: null, port: 11434, owner: null })
}

// Store admission: JSON copies and stale snapshots cannot acquire provenance.
export function assertCurrentOwnershipSnapshot(record) {
  const proof = issued.get(record)
  if (!proof || !proof.current()) fail('ownership_snapshot_untrusted')
  return validateOwnershipRecord(record)
}

// Verifiers belong to the trusted creation boundary, never to persisted JSON,
// Renderer, tool arguments or an API observation. No process operations here.
export function createOwnershipContract({ instanceId, generation, owner, verifyCreation, verifyControl, describeControl, now = Date.now }) {
  if (!identifier(owner) || typeof verifyCreation !== 'function' || typeof verifyControl !== 'function' || typeof now !== 'function' ||
    describeControl !== undefined && typeof describeControl !== 'function')
    fail('ownership_config_invalid')
  let state = createOwnershipState({ instanceId, generation }), revision = 0, created = false
  function snapshot() {
    const record = Object.freeze({ ...state }), captured = revision
    issued.set(record, { current: () => captured === revision })
    return record
  }
  function set(record) { state = validateOwnershipRecord(record, { instanceId, generation }); revision++; return snapshot() }
  function reset() { created = false; return set(createOwnershipState({ instanceId, generation })) }
  async function verified(check, evidence) {
    const captured = revision, record = Object.freeze({ ...state })
    let accepted = false
    try { accepted = await check(record, evidence) === true } catch { /* Proof failures never retain exception text. */ }
    if (captured !== revision) fail('ownership_operation_stale')
    return accepted
  }
  return Object.freeze({
    snapshot,
    reset,
    observeExternal({ pid, port = 11434, generation: observedGeneration = generation }) {
      if (observedGeneration !== generation) fail('ownership_generation_mismatch')
      if (!validPid(pid) || port !== 11434) fail('ownership_observation_invalid')
      if (state.state !== 'UNKNOWN') fail('ownership_transition_invalid')
      return set({ ...state, state: 'OBSERVED_EXTERNAL', mode: 'external', pid })
    },
    beginCreation() {
      if (state.state !== 'UNKNOWN') fail('ownership_transition_invalid')
      return set({ ...state, state: 'CREATION_PENDING', mode: 'owned', owner, createdAt: now() })
    },
    async recordCreation({ pid, evidence, generation: observedGeneration = generation }) {
      if (observedGeneration !== generation) fail('ownership_generation_mismatch')
      if (state.state !== 'CREATION_PENDING' || created) fail('ownership_transition_invalid')
      if (!validPid(pid)) fail('ownership_pid_invalid')
      // Validate the claimed PID against a trusted creation receipt/handle.
      const captured = revision
      let accepted = false
      try { accepted = await verifyCreation(Object.freeze({ ...state, pid }), evidence) === true } catch {}
      if (captured !== revision) fail('ownership_operation_stale')
      if (!accepted) fail('ownership_creation_rejected')
      created = true
      return set({ ...state, pid })
    },
    async confirmControl(evidence) {
      if (state.state !== 'CREATION_PENDING' || !created) fail('ownership_creation_required')
      if (!await verified(verifyControl, evidence)) fail('ownership_control_rejected')
      return set({ ...state, state: 'OWNED', ...(describeControl ? { runtimeControlProof: describeControl() } : {}) })
    },
    async checkControl(evidence) {
      if (state.state !== 'OWNED') fail('ownership_not_owned')
      if (!await verified(verifyControl, evidence)) { reset(); fail('ownership_control_lost') }
      return snapshot()
    },
  })
}
