import { importBrands } from './brands'
import { runDiscover } from './stage0-discover'
import { runFetch } from './stage1-fetch'
import { runParse } from './stage2-parse'
import { runGroup } from './stage3-group'
import { runEnrich } from './stage4-enrich'
import { runMedia } from './stage5-media'
import { runEmit } from './stage6-emit'
import { runCurate } from './stage7-curate'

const COMMANDS: Record<string, () => Promise<void>> = {
  discover: runDiscover,
  fetch: runFetch,
  parse: runParse,
  group: runGroup,
  enrich: () => runEnrich(),
  media: runMedia,
  curate: runCurate,
  emit: runEmit,
  brands: async () => { await importBrands() },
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
