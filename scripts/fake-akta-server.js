// Runs the fake akta.pro (scripts/lib/fake-akta.js) until stopped, to try the AKTA profile by hand without real
// credits. Start it, then start the dev server with the fake's address and key:
//
//   node scripts/fake-akta-server.js
//   AKTA_API_KEY=fake-key AKTA_BASE_URL=http://localhost:4011/api npm run dev
//
// Companies it knows (the website domain, or the name): canva.com, small.example, two.example (two candidates), and the
// name "canvas" (three candidates). Anything else answers "no match". "ratelimit.example" answers 429 and
// "broken.example" answers 500.
const { startFakeAkta } = require('./lib/fake-akta');

startFakeAkta(Number(process.env.PORT) || 4011).then((fake) => {
  console.log('Fake akta.pro on http://localhost:' + (Number(process.env.PORT) || 4011) + '/api (key: fake-key). Ctrl-C to stop.');
  process.on('SIGINT', () => void fake.stop().then(() => process.exit(0)));
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
