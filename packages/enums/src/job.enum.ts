export enum JobType {
  Generate = 'generate',
  Rig = 'rig',
  Convert = 'convert',
}

export enum JobStatus {
  Queued = 'queued',
  Running = 'running',
  Completed = 'completed',
  Failed = 'failed',
}
