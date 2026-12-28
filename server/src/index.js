const os = require('os');
const app = require('./app');
const { PORT } = require('./config');

const HOST = process.env.HOST || '0.0.0.0';

function getLanUrls(port) {
  const urls = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      const isIPv4 = net.family === 'IPv4' || net.family === 4;
      if (isIPv4 && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

app.listen(PORT, HOST, () => {
  console.log(`HelpDesk Pro API listening on:`);
  console.log(`  Laptop (local):  http://localhost:${PORT}`);
  const lanUrls = getLanUrls(PORT);
  if (lanUrls.length > 0) {
    for (const url of lanUrls) {
      console.log(`  Mobile (Wi-Fi):  ${url}`);
    }
  } else {
    console.log(`  Mobile (Wi-Fi):  http://<your-laptop-ip>:${PORT}`);
  }
});
