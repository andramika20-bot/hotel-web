/** @type {import('next').NextConfig} */
module.exports = {
  devIndicators: {
    position: "top-right",
  },
  experimental: {
    agentFeedback: true,
    authInterrupts: true,
    serverActions: {
      bodySizeLimit: "3mb",
    },
  },
  turbopack: {
    root: __dirname,
  },
};
