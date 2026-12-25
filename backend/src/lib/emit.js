let io = null;

function setIo(instance) {
  io = instance;
}

function getIo() {
  return io;
}

function emitAdmin(event, data) {
  if (io) io.to('admins').emit(event, data);
}

module.exports = { setIo, getIo, emitAdmin };
