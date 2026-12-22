import { MongoClient } from "mongodb"

const uri = process.env.MONGO_URI!
const options = {}

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined
}

if (!process.env.MONGO_URI) {
  throw new Error("❌ Please add MONGO_URI to .env.local")
}

/** One shared connection in every environment. If connect fails, the cache is cleared
 *  so the next request tries again instead of returning 500 until a restart. */
export function getClient(): Promise<MongoClient> {
  if (!global._mongoClientPromise) {
    global._mongoClientPromise = new MongoClient(uri, options).connect().catch((e) => {
      global._mongoClientPromise = undefined
      throw e
    })
  }
  return global._mongoClientPromise
}

// Importers do `await clientPromise`; each await goes through getClient(), so a failed
// connect is retried on the next request.
const clientPromise = {
  then: (onOk, onErr) => getClient().then(onOk, onErr),
  catch: (onErr) => getClient().catch(onErr),
  finally: (onDone) => getClient().finally(onDone),
  [Symbol.toStringTag]: "Promise",
} as Promise<MongoClient>

export default clientPromise
