import process from 'node:process';
import { createApp } from './server.ts';
import { startCatalogSyncLoop } from './src/server/catalog.ts';

const PORT = Number(process.env.PORT || 8080);
startCatalogSyncLoop();

createApp().listen(PORT, '0.0.0.0', () => {
  console.log(`M2A FIRIMU API listening on port ${PORT}`);
});
