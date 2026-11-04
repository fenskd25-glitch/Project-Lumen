import {toolError} from './contract.js'

/** Trusted in-process implementation, not a sandbox or generic HTTP client.
 * execute(input, {signal}) returns private raw data; normalizeResult(raw) returns
 * curated data matching resultSchema. validate(input) must return/resolve true.
 * Implementations must fix destinations/methods/headers and cooperate with abort.
 */
export function createToolAdapter(adapter) {
  if(!adapter||['execute','validate','normalizeResult'].some(key=>typeof adapter[key]!=='function'))throw toolError('tool_adapter_invalid')
  return Object.freeze(Object.fromEntries(['execute','validate','normalizeResult'].map(key=>[key,adapter[key].bind(adapter)])))
}
