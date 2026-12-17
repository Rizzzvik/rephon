import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // OpenNext expects Next.js production output in the standard `.next` directory.
  distDir: ".next",
  async redirects() {
    return [
      { source: "/about", destination: "/", permanent: true },
      { source: "/buy", destination: "/repair", permanent: true },
      { source: "/sell", destination: "/repair", permanent: true },
      { source: "/catalogue", destination: "/repair", permanent: true },
      { source: "/doorstep-service", destination: "/repair", permanent: true },
      { source: "/nearest-service", destination: "/repair", permanent: true },
      { source: "/track-request", destination: "/repair", permanent: true },
    ];
  },
};

export default nextConfig;

import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
