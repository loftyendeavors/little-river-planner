// The farm behind the sign-in page and People and Devices (js/signin.js): four renders and two maps of it, wide and tall, and cuts of them.
module.exports = [
  ...['wide', 'tall'].flatMap(shape => ['a', 'b', 'dawn', 'day', 'dusk', 'night'].map(name => `pictures/signin-${shape}-${name}.webp`)),
  ...['on-laptop', 'on-phone', 'on-tablet', 'jobs', 'whole', 'card'].map(name => `pictures/signin-${name}.webp`)
];
