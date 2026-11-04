export class GvaError extends Error {
  constructor(code, stage, message, options = {}) {
    super(message, options)
    this.name = 'GvaError'
    this.code = code
    this.stage = stage
  }
}

export function asGvaError(error, stage = 'internal') {
  if (error instanceof GvaError) return error
  return new GvaError('INTERNAL', stage, error?.message ? String(error.message) : String(error), { cause: error })
}
