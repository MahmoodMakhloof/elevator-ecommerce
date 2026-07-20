import { runDiscover } from './stage0-discover'

const COMMANDS: Record<string, () => Promise<void>> = {
  discover: runDiscover,
}

const main = async (): Promise<void> => {
  const cmd = process.argv[2]
  const fn = COMMANDS[cmd]
  if (!fn) {
    console.error(`unknown command: ${cmd}\navailable: ${Object.keys(COMMANDS).join(', ')}`)
    process.exit(1)
  }
  const started = Date.now()
  await fn()
  console.log(`${cmd} finished in ${Math.round((Date.now() - started) / 1000)}s`)
}

void main()
