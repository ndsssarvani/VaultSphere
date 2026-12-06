import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app';
import { createConfig } from './config';
import { startExpiryScheduler } from './services/expiryWorker';

async function main() {
  const baseConfig = createConfig();
  let mongoUri = baseConfig.mongoUri;
  let memoryServer: { stop: () => Promise<boolean> } | null = null;

  if (!baseConfig.isProduction) {
    try {
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 2000 });
    } catch {
      console.log('Local MongoDB not reachable; starting in-memory MongoDB for development...');
      const modName = 'mongodb-memory-server';
      const { MongoMemoryServer } = await import(modName);
      const mongod = await MongoMemoryServer.create();
      memoryServer = mongod;
      mongoUri = mongod.getUri();
      await mongoose.connect(mongoUri);
    }
  }

  const { app, config } = await createApp({ mongoUri });
  const stopScheduler = startExpiryScheduler(config.nowProvider);

  const server = app.listen(config.port, () => {
    console.log(`VaultSphere API listening on http://localhost:${config.port}`);
  });

  const shutdown = () => {
    stopScheduler();
    server.close(async () => {
      await mongoose.disconnect();
      if (memoryServer) {
        await memoryServer.stop();
      }
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start VaultSphere:', err);
  process.exit(1);
});
