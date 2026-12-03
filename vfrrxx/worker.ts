import { httpServerHandler } from 'cloudflare:node';
import { workerApp } from './server.ts';

if (!workerApp) {
  throw new Error('The vfrrxx Express application did not initialize.');
}

workerApp.listen(3000);

export default httpServerHandler({ port: 3000 });
