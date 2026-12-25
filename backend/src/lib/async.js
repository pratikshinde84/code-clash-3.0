/**
 * Express 4 does not forward errors thrown inside async route handlers to the
 * error middleware, so an async rejection becomes an unhandled promise
 * rejection and kills the process. This walks a finished router and wraps every
 * async handler so rejections are routed to next(err) instead.
 */
function wrapRouter(router) {
  for (const layer of router.stack || []) {
    const route = layer.route;
    if (!route) continue;
    for (const l of route.stack || []) {
      const fn = l.handle;
      if (typeof fn === 'function' && fn.constructor && fn.constructor.name === 'AsyncFunction') {
        l.handle = function wrapped(req, res, next) {
          fn(req, res, next).catch(next);
        };
      }
    }
  }
  return router;
}

module.exports = { wrapRouter };
