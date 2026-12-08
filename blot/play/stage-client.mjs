import { cp, mkdir } from 'node:fs/promises'
import { clientFiles } from './blot-server.mjs'

const source = new URL('./', import.meta.url)
const destination = new URL('../dist/play/', import.meta.url)
await mkdir(destination, { recursive: true })
await Promise.all([...clientFiles].map(file => cp(new URL(file, source), new URL(file, destination))))
await cp(new URL('assets/', source), new URL('assets/', destination), { recursive: true })
