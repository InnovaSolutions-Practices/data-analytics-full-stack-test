
let ready = true;

function isReady() {
  return ready;
}

function markNotReady() {
  ready = false;
}

export default {
  isReady,
  markNotReady
};
