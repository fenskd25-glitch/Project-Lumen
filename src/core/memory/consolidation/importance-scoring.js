/** Deterministic Host policy. Repetition counts distinct accepted event IDs only;
 * existing facts add context, never repeated-event credit. No model involved.
 */
export function scoreImportance({repetitions,userExpressed,emotion,stability}) {
  if(!Number.isSafeInteger(repetitions)||repetitions<1||typeof userExpressed!=='boolean'||
    ![emotion,stability].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('consolidation_signals_invalid')
  return Math.round((.25*(userExpressed?1:0)+.3*emotion+.25*stability+.2*Math.min(1,(repetitions-1)/2))*1000)/1000
}
export const CANDIDATE_THRESHOLD=.6
