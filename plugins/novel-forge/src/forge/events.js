/**
 * 运行事件类型常量。
 * 宿主、引擎、客户端共用这里的字符串。
 */

export const EVENT = Object.freeze({
  RUN_START: 'run-start',
  RUN_END: 'run-end',
  RUN_ERROR: 'run-error',
  RUN_PAUSED: 'run-paused',
  STAGE_START: 'stage-start',
  STAGE_END: 'stage-end',
  ITEM_START: 'item-start',
  ITEM_DONE: 'item-done',
  ITEM_ERROR: 'item-error',
  ARTIFACT: 'artifact',
  LLM: 'llm',
  LOG: 'log',
  PROGRESS: 'progress',
})
