const http = require('http');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

const app = require('./app');
const { setIo } = require('./lib/emit');

const PORT = process.env.PORT || 5000;
const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(','), methods: ['GET', 'POST'] },
});

// Real-time channel: admins join the "admins" room for live monitoring.
io.use((socket, next) => {
  try {
    const token = socket.handshake.query && socket.handshake.query.token;
    const payload = jwt.verify(token, SECRET);
    socket.data.role = payload.role;
    return next();
  } catch {
    return next(new Error('unauthorized'));
  }
});

io.on('connection', (socket) => {
  if (socket.data.role === 'ADMIN') socket.join('admins');
});

setIo(io);

server.listen(PORT, () => {
  console.log(`Code Clash backend listening on port ${PORT}`);
});

// Safety net: a database outage or any stray async rejection must degrade
// requests to errors instead of killing the whole competition server.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason && reason.message ? reason.message : reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err && err.message ? err.message : err);
});
