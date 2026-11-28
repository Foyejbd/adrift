import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const distPath = path.join(__dirname, 'dist');
const port = Number(process.env.PORT || 3000);

app.disable('x-powered-by');
app.use(express.static(distPath, { extensions: ['html'], maxAge: '1h' }));
app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
app.listen(port, '0.0.0.0', () => {
  console.log(`Adrift is serving on port ${port}`);
});
