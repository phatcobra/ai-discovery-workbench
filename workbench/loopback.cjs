// Process-local binding guard for Promptfoo 0.128.0 "view", whose CLI has no --host.
const net = require("node:net");
const original = net.Server.prototype.listen;
net.Server.prototype.listen = function (...args) {
  if (typeof args[0] === 'number' || (typeof args[0]==='string' && /^\d+$/.test(args[0]))) {
    if (typeof args[1] === "string") args[1] = "127.0.0.1";
    else args.splice(1,0,"127.0.0.1");
  } else if (args[0] && typeof args[0] === 'object' && 'port' in args[0]) {
    args[0] = {...args[0],host:"127.0.0.1"};
  } else throw Error("Only local TCP listeners are supported");
  return original.apply(this,args);
};
