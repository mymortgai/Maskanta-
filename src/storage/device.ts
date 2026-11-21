import { Capacitor, registerPlugin } from '@capacitor/core'

interface DeviceVault {
  unlock(): Promise<void>
  lock(): Promise<void>
  read(): Promise<{ data?: string }>
  write(options: { data: string }): Promise<void>
  clear(): Promise<void>
  saveFile(options: { name: string; content: string; mime: string }): Promise<{ saved: boolean }>
  chooseFile(): Promise<{ content?: string }>
  addListener(event: 'locked', listener: () => void): Promise<{ remove: () => Promise<void> }>
}

export const native = Capacitor.getPlatform() === 'android'
export const deviceVault = registerPlugin<DeviceVault>('DeviceVault')
