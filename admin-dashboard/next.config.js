const fs = require('fs');
const path = require('path');

// Ensure that .next/server/middleware-manifest.json is always guaranteed to exist
function ensureMiddlewareManifest() {
  try {
    const serverDir = path.join(__dirname, '.next', 'server');
    if (!fs.existsSync(serverDir)) {
      fs.mkdirSync(serverDir, { recursive: true });
    }
    const manifestPath = path.join(serverDir, 'middleware-manifest.json');
    if (!fs.existsSync(manifestPath)) {
      const fallback = {
        version: 3,
        middleware: {},
        functions: {},
        sortedMiddleware: [],
      };
      fs.writeFileSync(manifestPath, JSON.stringify(fallback, null, 2), 'utf8');
    }
  } catch (err) {
    // Non-fatal if directory is briefly locked
  }
}

// Guarantee manifest on initial Next.js configuration evaluation
ensureMiddlewareManifest();

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  compress: true,
  poweredByHeader: false,
  distDir: '.next',
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
      },
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      ensureMiddlewareManifest();
    }
    return config;
  },
};

module.exports = nextConfig;
