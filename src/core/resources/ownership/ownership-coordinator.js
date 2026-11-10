import { ownershipError } from './ownership-contract.js'
import { createResourceCoordinator } from '../resource-coordinator.js'
import { createOllamaAdapter } from '../ollama-adapter.js'

// Optional in-process binding; not a second coordinator or an execution queue.
export function createOwnershipScopedCoordinator({ runtime, adapter = createOllamaAdapter(), ...timing }) {
  async function guarded(method) {
    if (runtime.snapshot().state !== 'OWNED') throw ownershipError('ownership_not_owned')
    await runtime.verify()
    return adapter[method]()
  }
  return createResourceCoordinator({ ...timing, adapter: {
    inspect: () => guarded('inspect'), load: () => guarded('load'), unload: () => guarded('unload'),
  } })
}
