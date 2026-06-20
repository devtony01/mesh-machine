export enum ExportFormat {
  GLB = 'glb',
  BPY = 'bpy',
  FBX = 'fbx'
}

export enum ModalJobType {
  Generate = 'generate',
  Rig = 'rig',
  Convert = 'convert',
}

export enum ModalJobStatus {
  Queued = 'queued',
  Running = 'running',
  Completed = 'completed',
  Failed = 'failed',
}
