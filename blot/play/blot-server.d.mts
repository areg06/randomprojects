import type { Server } from 'node:http'
import type { Plugin } from 'vite'

export declare const clientFiles: ReadonlySet<string>
export declare function blotRoomsPlugin(): Plugin
export declare function createBlotServer(options?: { botDelay?: number }): Server
